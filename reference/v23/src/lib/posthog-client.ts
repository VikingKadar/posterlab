"use client";
import posthog from "posthog-js";

/** Every customer image also carries class="ph-no-capture". The selector is the safety net. */
export function initPostHog(key: string, host = "https://us.i.posthog.com"): void {
  posthog.init(key, {
    api_host: host,
    person_profiles: "identified_only",
    autocapture: false,
    session_recording: {
      maskAllInputs: true,
      blockSelector: "[data-private], input[type=file], img[src^='blob:'], img[src^='data:'], img[src*='/api/previews/'], canvas",
      maskCapturedNetworkRequestFn: (request) => (request.name ? { ...request, name: request.name.split("?")[0] } : request),
    },
    before_send: (event) => {
      for (const k of ["$current_url", "$referrer", "$initial_current_url"]) {
        const v = event?.properties?.[k];
        if (event && typeof v === "string") event.properties[k] = v.replace(/([?&])(session_id|token|sig)=[^&]*/g, "$1$2=redacted");
      }
      return event;
    },
  });
}
