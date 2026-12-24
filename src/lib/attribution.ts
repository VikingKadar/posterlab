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
    if (typeof parsed.landing_path === "string") touch.landing_path = parsed.landing_path.slice(0, 200);
    if (typeof parsed.angle === "string" && parsed.angle.trim()) touch.angle = parsed.angle.trim().slice(0, 80);
    if (typeof parsed.style === "string" && parsed.style.trim()) touch.style = parsed.style.trim().slice(0, 40);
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
  if (angle) touch.angle = angle.slice(0, 80);
  if (style) touch.style = style.slice(0, 40);
  if (Object.keys(touch).length > 0) {
    touch.captured_at = now;
    touch.landing_path = path.slice(0, 200);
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

export function flattenAttributionForStripe(state: AttributionState): Record<string, string> {
  const out: Record<string, string> = {};
  const write = (prefix: string, touch: TouchSnapshot) => {
    for (const key of ATTRIBUTION_KEYS) {
      const value = touch[key];
      if (typeof value === "string" && value) out[`${prefix}${key}`] = value.slice(0, 500);
    }
    if (touch.fbclid_ts) out[`${prefix}fbclid_ts`] = String(touch.fbclid_ts);
    if (touch.angle) out[`${prefix}angle`] = touch.angle;
    if (touch.style) out[`${prefix}style`] = touch.style;
  };
  write("", state.lastTouch);
  write("ft_", state.firstTouch);
  return out;
}

export function lastTouchAttribution(state: AttributionState): Attribution {
  return sanitizeAttribution(state.lastTouch);
}
