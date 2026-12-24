"use client";
import { analyticsUrl, scrubAnalyticsUrls } from "@/lib/analytics-url";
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
      maskCapturedNetworkRequestFn: (request) => (request.name ? { ...request, name: analyticsUrl(request.name) ?? "/other" } : request),
    },
    before_send: (event) => {
      if (event?.properties) scrubAnalyticsUrls(event.properties);
      return event;
    },
  });
}
