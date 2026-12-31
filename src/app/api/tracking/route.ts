import { NextResponse } from "next/server";
import { allowAnalyticsScripts } from "@/lib/analytics-url";
import { requestGrant, sameOrigin } from "@/lib/privacy-store";
import { newEventId, sendMetaCapi, sendPostHog } from "@/lib/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Never trust client flags, IDs, contacts, free text, URLs, or checkout and order events.
export async function POST(request: Request) {
  const skip = () => new NextResponse(null, { status: 204 });
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const grant = await requestGrant(request.headers);
  if (process.env.OPTIONAL_MEASUREMENT_ENABLED !== "true" || (!grant?.analytics && !grant?.ads)) return skip();
  const raw = await request.text();
  if (raw.length > 512) return new NextResponse(null, { status: 413 });
  let input;
  try { input = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  const path = input?.path;
  if (input?.event !== "landing_view" || typeof path !== "string" ||
      !/^\/[a-z0-9/-]*$/.test(path) || path.includes("//") || path.startsWith("/create")) return skip();
  const url = new URL(request.url).origin + path;
  if (!allowAnalyticsScripts(url, request.headers.get("referer") ?? "")) return skip();
  const event = { event: "landing_view" as const, eventId: newEventId(), url, properties: { path } };
  await Promise.all([
    grant.analytics && sendPostHog({ ...event, distinctId: grant.analytics }),
    grant.ads && sendMetaCapi({ ...event, distinctId: grant.ads, userData: { visitorId: grant.ads } }),
  ]);
  return skip();
}
