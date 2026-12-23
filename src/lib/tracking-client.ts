"use client";

import { analyticsUrl } from "@/lib/analytics-url";
import {
  ATTRIBUTION_KEYS,
  META_EVENT_MAP,
  sanitizeAttribution,
  type Attribution,
  type TrackingEventName,
} from "@/lib/tracking-events";

const ATTR_KEY = "posterlab_attribution";
const VISITOR_KEY = "posterlab_visitor_id";
const LANDING_KEY = "posterlab_landing_fired";

type Fbq = (...args: unknown[]) => void;
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export function browserEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function getVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = browserEventId();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return browserEventId();
  }
}

/** Capture utm_* / fbclid once per browser tab at landing_view. */
export function captureAttributionFromLocation(): Attribution {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const raw: Record<string, string | number> = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = params.get(key);
    if (value) raw[key] = value;
  }
  if (raw.fbclid) raw.fbclid_ts = Date.now();
  const attribution = sanitizeAttribution(raw);
  try {
    window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(attribution));
  } catch {
    // Private browsing may disable storage; attribution is best-effort only.
  }
  return attribution;
}

export function getAttribution(): Attribution {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(ATTR_KEY);
    return raw ? sanitizeAttribution(JSON.parse(raw) as unknown) : {};
  } catch {
    return {};
  }
}

function fireMetaPixel(
  event: TrackingEventName,
  eventId: string,
  properties: Record<string, unknown>,
): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  const definition = META_EVENT_MAP[event];
  if (!definition) return;
  const options = { eventID: eventId };
  if (definition.custom) window.fbq("trackCustom", definition.name, properties, options);
  else window.fbq("track", definition.name, properties, options);
}

/** Meta Pixel browser-only half for server-generated events (checkout_started). */
export function fireMetaPixelForEvent(
  event: TrackingEventName,
  eventId: string,
  properties: Record<string, unknown>,
): void {
  fireMetaPixel(event, eventId, properties);
}

export function initMetaPixel(pixelId: string): void {
  if (!pixelId || typeof window === "undefined" || typeof window.fbq === "function") return;
  const fbq: Fbq & { callMethod?: Fbq; queue?: unknown[]; loaded?: boolean; version?: string; push?: Fbq } = function (
    ...args: unknown[]
  ) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue?.push(args);
  };
  fbq.queue = [];
  fbq.push = fbq as unknown as Fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  window.fbq = fbq as Fbq;
  window._fbq = fbq as Fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  // Initialise only. PageView is sent by our canonical landing_view event with an event_id,
  // so the automatic base-code PageView would double count and is deliberately omitted.
  window.fbq("init", pixelId);
}

/**
 * Sends one canonical browser event:
 * 1) Meta Pixel (same event_id) when the event maps to Meta,
 * 2) first-party relay for PostHog + Meta CAPI (same event_id).
 */
export function trackBrowserEvent(
  event: TrackingEventName,
  properties: Record<string, unknown> = {},
): string {
  if (typeof window === "undefined") return "";
  const eventId = browserEventId();
  fireMetaPixel(event, eventId, properties);
  const payload = {
    event,
    event_id: eventId,
    distinct_id: getVisitorId(),
    properties,
    url: analyticsUrl(window.location.href),
    referrer: analyticsUrl(document.referrer, true),
    attribution: getAttribution(),
  };
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      const sent = navigator.sendBeacon("/api/tracking", blob);
      if (sent) return eventId;
    }
  } catch {
    // fall through to fetch
  }
  void fetch("/api/tracking", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
  return eventId;
}

/** Fires landing_view once per browser tab/session and captures attribution. */
export function trackLandingViewOnce(): void {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(LANDING_KEY)) return;
    window.sessionStorage.setItem(LANDING_KEY, "1");
  } catch {
    // If sessionStorage is unavailable, still send the event once for this page load.
  }
  captureAttributionFromLocation();
  trackBrowserEvent("landing_view", {
    path: analyticsUrl(window.location.pathname),
    referrer: analyticsUrl(document.referrer, true),
  });
}
