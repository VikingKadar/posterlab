import { analyticsUrl, scrubAnalyticsUrls } from "@/lib/analytics-url";
import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { clientIp, jsonError } from "@/lib/http";
import {
  dispatchTrackingEvent,
  fbcFromFbclid,
  isValidClientTrackingEvent,
  readCookie,
  sanitizeClientProperties,
} from "@/lib/tracking";
import { sanitizeAttribution, UUID_PATTERN } from "@/lib/tracking-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * First-party relay for canonical browser events. It fans out to PostHog and
 * (for Meta-mapped events) server-side CAPI using the SAME event_id as the pixel.
 */
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 16_384) throw new AppError("Tracking payload is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new AppError("Invalid tracking payload.");
    }
    const event = body.event;
    if (!isValidClientTrackingEvent(event)) throw new AppError("Unknown tracking event.", 400);
    const eventId = typeof body.event_id === "string" ? body.event_id : "";
    if (!UUID_PATTERN.test(eventId)) throw new AppError("event_id must be a UUID.", 400);
    const distinctId = typeof body.distinct_id === "string" ? body.distinct_id.slice(0, 80) : "";
    if (!distinctId) throw new AppError("distinct_id is required.", 400);

    const url = typeof body.url === "string" && /^https?:\/\//.test(body.url) ? analyticsUrl(body.url.slice(0, 2048)) : undefined;
    const referrer = typeof body.referrer === "string" ? analyticsUrl(body.referrer.slice(0, 2048), true) : undefined;
    const attribution = sanitizeAttribution(body.attribution);
    const properties = sanitizeClientProperties(event, body.properties);
    scrubAnalyticsUrls(properties);
    if (event === "landing_view") {
      if (attribution.utm_source) properties.utm_source = String(attribution.utm_source);
      if (attribution.utm_medium) properties.utm_medium = String(attribution.utm_medium);
      if (attribution.utm_campaign) properties.utm_campaign = String(attribution.utm_campaign);
      if (attribution.fbclid) properties.fbclid = String(attribution.fbclid);
    }

    const headers = request.headers;
    const cookieHeader = headers.get("cookie");
    const userData = {
      visitorId: distinctId,
      ip: clientIp(headers),
      userAgent: headers.get("user-agent") ?? undefined,
      fbp: readCookie(cookieHeader, "_fbp"),
      fbc:
        readCookie(cookieHeader, "_fbc") ??
        fbcFromFbclid(
          typeof attribution.fbclid === "string" ? attribution.fbclid : undefined,
          attribution.fbclid_ts,
        ),
    };

    const results = await dispatchTrackingEvent({
      event,
      eventId,
      distinctId,
      properties,
      url,
      referrer,
      attribution,
      userData,
    });
    return NextResponse.json({ ok: true, event, event_id: eventId, results: { posthog: results.posthog, meta: results.meta } });
  } catch (error) {
    return jsonError(error);
  }
}
