import { createHash, randomUUID } from "node:crypto";
import {
  META_EVENT_MAP,
  isClientTrackingEvent,
  isTrackingEventName,
  type Attribution,
  type TrackingEventName,
} from "@/lib/tracking-events";
import { metaCapiEnabled } from "@/lib/env";
import { stripQuery } from "@/server/meta-capi";
import { scrubAnalyticsUrls } from "@/lib/analytics-url";

export type TrackingPropertyValue = string | number | boolean | string[] | number[];
export type TrackingProperties = Record<string, TrackingPropertyValue>;

export type TrackingUserData = {
  email?: string;
  visitorId?: string;
  ip?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
};

export type TrackingEventInput = {
  event: TrackingEventName;
  eventId?: string;
  distinctId: string;
  properties?: TrackingProperties;
  url?: string;
  referrer?: string;
  attribution?: Attribution;
  userData?: TrackingUserData;
  timestampMs?: number;
  fetchImpl?: typeof fetch;
};

export type TrackingDispatchResult = {
  eventId: string;
  posthog: "sent" | "skipped" | "failed";
  meta: "sent" | "skipped" | "failed";
};

export function newEventId(): string {
  return randomUUID();
}

/** Per-platform retry backoff for failed Meta / PostHog deliveries, in minutes. */
export const RETRY_DELAY_MINUTES = [1, 5, 15, 60, 180, 360] as const;

/** Delay in minutes for a given 0-based retry attempt; stays at the last rung past six attempts. */
export function retryDelayMinutes(attempt: number): number {
  const a = Math.max(0, Math.floor(attempt));
  return RETRY_DELAY_MINUTES[Math.min(a, RETRY_DELAY_MINUTES.length - 1)] ?? 360;
}

export function hashSha256(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export function trackingConfig() {
  return {
    posthogKey: process.env.POSTHOG_API_KEY || process.env.NEXT_PUBLIC_POSTHOG_KEY || "",
    posthogHost: (process.env.POSTHOG_HOST || process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com").replace(/\/$/, ""),
    metaPixelId: process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || "",
    metaToken: process.env.META_CAPI_ACCESS_TOKEN || "",
    metaApiVersion: process.env.META_CAPI_API_VERSION || "v24.0",
    metaTestEventCode: process.env.META_CAPI_TEST_EVENT_CODE || "",
  };
}

export function fbcFromFbclid(fbclid: string | undefined, ts: number | string | undefined): string | undefined {
  if (!fbclid) return undefined;
  const clickTs = Number(ts);
  // fbc creationTime is 13-digit milliseconds. Never divide by 1000; the fallback is Date.now() (ms).
  const safeTs = Number.isFinite(clickTs) && clickTs > 0 ? Math.floor(clickTs) : Date.now();
  return `fb.1.${safeTs}.${fbclid}`;
}

export function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

/** Strict allowlist for events accepted from the browser relay. */
export function sanitizeClientProperties(event: TrackingEventName, input: unknown): TrackingProperties {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: TrackingProperties = {};
  const str = (key: string, max = 120) => {
    if (typeof raw[key] === "string" && raw[key].trim()) out[key] = raw[key].trim().slice(0, max);
  };
  const num = (key: string) => {
    if (typeof raw[key] === "number" && Number.isFinite(raw[key])) out[key] = raw[key] as number;
  };
  const bool = (key: string) => {
    if (typeof raw[key] === "boolean") out[key] = raw[key] as boolean;
  };

  if (event === "landing_view") {
    str("path", 300);
    str("referrer", 300);
  } else if (event === "style_selected") {
    if (raw.style === "gallery" || raw.style === "scandinavian" || raw.style === "royal") out.style = raw.style;
    bool("preselected");
  } else if (event === "photo_upload_started") {
    str("source", 30);
  } else if (event === "photo_uploaded") {
    if (typeof raw.mime_type === "string") out.mime_type = raw.mime_type.slice(0, 60);
    bool("converted_heic");
    num("size_kb");
  } else if (event === "preview_generated") {
    if (raw.style === "gallery" || raw.style === "scandinavian" || raw.style === "royal") out.style = raw.style;
    if (raw.preview_num === 1 || raw.preview_num === 2) out.preview_num = raw.preview_num;
    num("load_time_ms");
  } else if (event === "variant_changed") {
    if (raw.frame === "black" || raw.frame === "oak") out.frame = raw.frame;
    if (raw.pack === "single" || raw.pack === "two_pack") out.pack = raw.pack;
    bool("digital_bump");
  }
  return out;
}

export function buildPostHogPayload(input: {
  event: TrackingEventName;
  eventId: string;
  distinctId: string;
  properties?: TrackingProperties;
  url?: string;
  referrer?: string;
  attribution?: Attribution;
  timestampMs?: number;
}) {
  const { posthogKey } = trackingConfig();
  const timestamp = new Date(input.timestampMs ?? Date.now()).toISOString();
  const properties: Record<string, unknown> = {
    ...(input.attribution ?? {}),
    ...(input.properties ?? {}),
    event_id: input.eventId,
    $insert_id: input.eventId,
    ...(input.url ? { $current_url: input.url } : {}),
    ...(input.referrer ? { $referrer: input.referrer } : {}),
    distinct_id: input.distinctId,
  };
  scrubAnalyticsUrls(properties);
  return {
    api_key: posthogKey,
    event: input.event,
    distinct_id: input.distinctId,
    properties,
    timestamp,
  };
}

export function buildMetaUserData(user: TrackingUserData = {}): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (user.email) data.em = [hashSha256(user.email)];
  if (user.visitorId) data.external_id = [hashSha256(user.visitorId)];
  if (user.ip) data.client_ip_address = user.ip;
  if (user.userAgent) data.client_user_agent = user.userAgent.slice(0, 500);
  if (user.fbp) data.fbp = user.fbp;
  if (user.fbc) data.fbc = user.fbc;
  return data;
}

export function buildMetaCapiPayload(input: {
  event: TrackingEventName;
  eventId: string;
  properties?: TrackingProperties;
  url?: string;
  userData?: TrackingUserData;
  timestampMs?: number;
}) {
  const definition = META_EVENT_MAP[input.event];
  if (!definition) return null;
  const config = trackingConfig();
  const customData = { ...(input.properties ?? {}), event_id: input.eventId };
  scrubAnalyticsUrls(customData);
  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: definition.name,
        event_time: Math.floor((input.timestampMs ?? Date.now()) / 1000),
        event_id: input.eventId,
        action_source: "website",
        event_source_url: stripQuery(input.url ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
        user_data: buildMetaUserData(input.userData),
        custom_data: customData,
      },
    ],
  };
  if (config.metaTestEventCode) payload.test_event_code = config.metaTestEventCode;
  return payload;
}

async function postJson(fetchImpl: typeof fetch, url: string, body: unknown, timeoutMs = 5000): Promise<Response> {
  return fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function sendPostHog(input: TrackingEventInput): Promise<"sent" | "skipped" | "failed"> {
  const config = trackingConfig();
  if (!config.posthogKey) return "skipped";
  try {
    const payload = buildPostHogPayload({
      event: input.event,
      eventId: input.eventId ?? "",
      distinctId: input.distinctId,
      properties: input.properties,
      url: input.url,
      referrer: input.referrer,
      attribution: input.attribution,
      timestampMs: input.timestampMs,
    });
    const response = await postJson(input.fetchImpl ?? fetch, `${config.posthogHost}/capture/`, payload);
    if (!response.ok) {
      console.error(`[tracking] PostHog ${input.event} failed (${response.status})`);
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error(`[tracking] PostHog ${input.event} failed`, error instanceof Error ? error.message : "unknown");
    return "failed";
  }
}

export async function sendMetaCapi(input: TrackingEventInput): Promise<"sent" | "skipped" | "failed"> {
  const config = trackingConfig();
  // CAPI stays stubbed until META_CAPI_ENABLED=true and a real token is provided.
  if (!metaCapiEnabled() || !config.metaPixelId || !config.metaToken) return "skipped";
  const payload = buildMetaCapiPayload({
    event: input.event,
    eventId: input.eventId ?? "",
    properties: input.properties,
    url: input.url,
    userData: input.userData,
    timestampMs: input.timestampMs,
  });
  if (!payload) return "skipped";
  try {
    const response = await postJson(
      input.fetchImpl ?? fetch,
      `https://graph.facebook.com/${config.metaApiVersion}/${config.metaPixelId}/events`,
      { ...payload, access_token: config.metaToken },
    );
    if (!response.ok) {
      console.error(`[tracking] Meta CAPI ${input.event} failed (${response.status})`);
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error(`[tracking] Meta CAPI ${input.event} failed`, error instanceof Error ? error.message : "unknown");
    return "failed";
  }
}

/** Sends PostHog and (when mapped) Meta CAPI with one shared event_id. Never throws. */
export async function dispatchTrackingEvent(input: TrackingEventInput): Promise<TrackingDispatchResult> {
  const eventId = input.eventId ?? newEventId();
  const [posthog, meta] = await Promise.all([
    sendPostHog({ ...input, eventId }),
    sendMetaCapi({ ...input, eventId }),
  ]);
  return { eventId, posthog, meta };
}

export function isValidClientTrackingEvent(name: unknown): name is TrackingEventName {
  return isTrackingEventName(name) && isClientTrackingEvent(name);
}
