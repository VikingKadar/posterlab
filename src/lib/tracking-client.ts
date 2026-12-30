"use client";

import { allowAnalyticsScripts } from "@/lib/analytics-url";

export function hasGpc() {
  return typeof navigator !== "undefined" &&
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export function privacyHeaders() {
  return { "Content-Type": "application/json", "X-PL-GPC": hasGpc() ? "1" : "0" };
}

// Remove records left by the former browser tracker. Do not copy their values.
export function clearOldTracking() {
  const keys = ["posterlab_visitor_id", "posterlab_attr_first", "posterlab_attr_last",
    "posterlab_attribution", "posterlab_landing_fired"];
  for (const kind of ["sessionStorage", "localStorage"] as const) {
    try {
      const storage = window[kind];
      for (const key of keys) storage.removeItem(key);
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key && /^(?:posterlab:preview_generated:|ph_phc_)/.test(key)) storage.removeItem(key);
      }
    } catch { /* Storage may already be blocked. */ }
  }
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0].trim();
    if (/^(?:pl_attr_first|pl_attr_last|pl_angle|pl_style|_fbp|_fbc|ph_phc_[\w-]+)$/.test(name)) {
      document.cookie = name + "=; Max-Age=0; Path=/; SameSite=Lax";
    }
  }
}

// No third-party SDK, browser id, advertising cookie, raw URL or private event.
export function recordPublicVisit(choice: { analytics: boolean; ads: boolean }) {
  if (!choice.analytics && (!choice.ads || hasGpc())) return;
  const { pathname, href } = window.location;
  if (!allowAnalyticsScripts(href, document.referrer) || pathname.startsWith("/create")) return;
  void fetch("/api/tracking", {
    method: "POST", headers: privacyHeaders(), referrerPolicy: "no-referrer",
    body: JSON.stringify({ event: "landing_view", path: pathname }),
  }).catch(() => undefined);
}
