import { analyticsUrl, containsPrivateLink } from "@/lib/analytics-url";
import {
  ATTRIBUTION_KEYS,
  sanitizeAttribution,
  type Attribution,
} from "@/lib/tracking-events";

export const FIRST_TOUCH_COOKIE = "pl_attr_first";
export const LAST_TOUCH_COOKIE = "pl_attr_last";
export const ANGLE_COOKIE = "pl_angle";
export const STYLE_COOKIE = "pl_style";

export type TouchSnapshot = Attribution & {
  captured_at?: number;
  landing_path?: string;
  angle?: string;
  style?: string;
};

export type AttributionState = {
  firstTouch: TouchSnapshot;
  lastTouch: TouchSnapshot;
};

const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;

export function parseTouch(raw: string | undefined | null): TouchSnapshot {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const attribution = sanitizeAttribution(parsed);
    const touch: TouchSnapshot = { ...attribution };
    if (typeof parsed.captured_at === "number" && Number.isFinite(parsed.captured_at)) {
      touch.captured_at = Math.floor(parsed.captured_at);
    }
    if (typeof parsed.landing_path === "string") touch.landing_path = analyticsUrl(parsed.landing_path);
    if (typeof parsed.angle === "string" && parsed.angle.trim() && !containsPrivateLink(parsed.angle)) touch.angle = parsed.angle.trim().slice(0, 80);
    if (typeof parsed.style === "string" && parsed.style.trim() && !containsPrivateLink(parsed.style)) touch.style = parsed.style.trim().slice(0, 40);
    return touch;
  } catch {
    return {};
  }
}

export function serializeTouch(touch: TouchSnapshot): string {
  return JSON.stringify(touch);
}

export function touchFromSearch(search: string, path = "/", now = Date.now()): TouchSnapshot {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raw: Record<string, string | number> = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = params.get(key);
    if (value) raw[key] = value;
  }
  if (raw.fbclid) raw.fbclid_ts = now;
  const attribution = sanitizeAttribution(raw);
  const touch: TouchSnapshot = { ...attribution };
  const angle = params.get("angle")?.trim();
  const style = params.get("style")?.trim();
  if (angle && !containsPrivateLink(angle)) touch.angle = angle.slice(0, 80);
  if (style && !containsPrivateLink(style)) touch.style = style.slice(0, 40);
  if (Object.keys(touch).length > 0) {
    touch.captured_at = now;
    touch.landing_path = analyticsUrl(path);
  }
  return touch;
}

export function hasCampaignSignal(touch: TouchSnapshot): boolean {
  return ATTRIBUTION_KEYS.some((key) => Boolean(touch[key])) || Boolean(touch.angle) || Boolean(touch.style);
}

export function mergeTouches(existingFirst: TouchSnapshot, existingLast: TouchSnapshot, incoming: TouchSnapshot): AttributionState {
  const firstTouch = hasCampaignSignal(existingFirst) ? existingFirst : hasCampaignSignal(incoming) ? incoming : existingFirst;
  const lastTouch = hasCampaignSignal(incoming) ? incoming : existingLast;
  return { firstTouch, lastTouch };
}

export function attributionCookieHeader(name: string, value: string, secure: boolean): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function lastTouchAttribution(state: AttributionState): Attribution {
  return sanitizeAttribution(state.lastTouch);
}
