// Only public page routes belong in analytics. Never include a preview ID,
// checkout token, arbitrary path, credentials, query string or fragment.
const PUBLIC_PATH = /^\/(?:about|create|custom-pet-portrait-guide|valentines-pet-portrait|products\/custom-pet-portrait-(?:single|two-pack)(?:-digital)?|custom-(?:cat|dog)-portrait|privacy|shipping-returns|styles\/the-(?:gallery|royal|scandinavian)|success|terms)?$/;

export function analyticsUrl(value: string, originOnly = false): string | undefined {
  try {
    const relative = value.startsWith("/") && !value.startsWith("//");
    const url = relative ? new URL(value, "https://local.invalid") : new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (originOnly) return relative ? undefined : url.origin;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const route = PUBLIC_PATH.test(path) ? path : /^\/preview(?:\/|$)/.test(path) ? "/preview" : "/other";
    return relative ? route : url.origin + route;
  } catch {
    return undefined;
  }
}

export function scrubAnalyticsUrls(properties: Record<string, unknown>, depth = 0): void {
  for (const key of ["$current_url", "$initial_current_url", "$pathname", "$initial_pathname", "path", "url", "landing_path", "referrer", "$referrer", "$initial_referrer"]) {
    if (!(key in properties)) continue;
    const raw = properties[key];
    const safe = typeof raw === "string" ? analyticsUrl(raw, key.endsWith("referrer")) : undefined;
    if (safe) properties[key] = safe;
    else delete properties[key];
  }
  for (const [key, value] of Object.entries(properties)) {
    // PostHog can include first-touch URLs in nested $set / $set_once objects.
    if (value && typeof value === "object") {
      if (depth >= 4) {
        delete properties[key];
        continue;
      }
      const copy = Array.isArray(value) ? [...value] : { ...value };
      scrubAnalyticsUrls(copy as Record<string, unknown>, depth + 1);
      properties[key] = copy;
    }
    if (/^(?:session_id|checkout_session_id|preview_id|recovery_url|signed_url)$/i.test(key) ||
        (typeof value === "string" && containsPrivateLink(value))) delete properties[key];
  }
}

/** Match literal and percent-encoded checkout and recovery links in campaign text. */
export function containsPrivateLink(value: string) {
  let text = value;
  for (let i = 0; i < 3; i++) {
    if (/\b(?:session_id|checkout_session_id|preview_id|recovery_token)=|[?&](?:r|token)=|\/(?:preview|api\/(?:orders|previews|print)|checkout)\/|cs_(?:test|live)_|checkout\.stripe\.com\//i.test(text)) return true;
    if (!text.includes("%")) break;
    try { text = decodeURIComponent(text); } catch { break; }
  }
  return false;
}

/** Vendor scripts read the whole browser address independently of explicit event fields. */
export function allowAnalyticsScripts(href: string, referrer = "") {
  try {
    const url = new URL(href);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (!PUBLIC_PATH.test(path) || path === "/success" || path === "/create" || url.username || url.password) return false;
    if (containsPrivateLink(href) || containsPrivateLink(referrer)) return false;
    return !url.searchParams.has("r") && !url.searchParams.has("token");
  } catch {
    return false;
  }
}
