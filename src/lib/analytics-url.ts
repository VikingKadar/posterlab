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

export function scrubAnalyticsUrls(properties: Record<string, unknown>): void {
  for (const key of ["$current_url", "$initial_current_url", "$pathname", "$initial_pathname", "path", "referrer", "$referrer", "$initial_referrer"]) {
    if (!(key in properties)) continue;
    const raw = properties[key];
    const safe = typeof raw === "string" ? analyticsUrl(raw, key.endsWith("referrer")) : undefined;
    if (safe) properties[key] = safe;
    else delete properties[key];
  }
}
