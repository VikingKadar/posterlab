import { containsPrivateLink } from "@/lib/analytics-url";

/** Shared canonical tracking contract. Keep these eight names unchanged. */
export const TRACKING_EVENT_NAMES = [
  "landing_view",
  "style_selected",
  "photo_upload_started",
  "photo_uploaded",
  "preview_generated",
  "variant_changed",
  "checkout_started",
  "order_completed",
] as const;

export type TrackingEventName = (typeof TRACKING_EVENT_NAMES)[number];

export type MetaEventDefinition = { name: string; custom: boolean };

export const META_EVENT_MAP: Record<TrackingEventName, MetaEventDefinition | null> = {
  landing_view: { name: "PageView", custom: false },
  style_selected: { name: "ViewContent", custom: false },
  photo_upload_started: null,
  photo_uploaded: null,
  preview_generated: { name: "PreviewGenerated", custom: true },
  variant_changed: null,
  checkout_started: { name: "InitiateCheckout", custom: false },
  order_completed: { name: "Purchase", custom: false },
};

/** Events a browser may submit to /api/tracking. Checkout and order events are emitted server-side only. */
export const CLIENT_TRACKING_EVENTS: readonly TrackingEventName[] = [
  "landing_view",
  "style_selected",
  "photo_upload_started",
  "photo_uploaded",
  "preview_generated",
  "variant_changed",
];

export function isTrackingEventName(value: unknown): value is TrackingEventName {
  return typeof value === "string" && (TRACKING_EVENT_NAMES as readonly string[]).includes(value);
}

export const ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
] as const;

export type Attribution = Partial<Record<(typeof ATTRIBUTION_KEYS)[number] | "fbclid_ts", string | number>>;

export function sanitizeAttribution(input: unknown): Attribution {
  if (!input || typeof input !== "object") return {};
  const source = input as Record<string, unknown>;
  const result: Attribution = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = source[key];
    if (typeof value === "string" && value.trim() && !containsPrivateLink(value)) result[key] = value.trim().slice(0, 200);
  }
  const ts = Number(source.fbclid_ts);
  if (Number.isFinite(ts) && ts > 0) result.fbclid_ts = Math.floor(ts);
  return result;
}

export function isClientTrackingEvent(name: TrackingEventName): boolean {
  return CLIENT_TRACKING_EVENTS.includes(name);
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
