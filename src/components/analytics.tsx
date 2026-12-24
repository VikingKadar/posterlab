"use client";

import { useEffect } from "react";
import { initPostHog } from "@/lib/posthog-client";
import { captureAttributionFromLocation, initMetaPixel, trackLandingViewOnce } from "@/lib/tracking-client";

/**
 * Loads Meta Pixel (if configured) and sends the canonical landing_view once per
 * browser tab. PostHog and Meta CAPI are sent by /api/tracking with the same event_id.
 * When a PostHog key is configured, session replay is enabled with input masking and
 * customer-photo blocking (ph-no-capture + blockSelector).
 */
export function Analytics({ metaPixelId, posthogKey }: { metaPixelId: string; posthogKey: string }) {
  useEffect(() => {
    initMetaPixel(metaPixelId);
    if (posthogKey) initPostHog(posthogKey);
    captureAttributionFromLocation();
    trackLandingViewOnce();
  }, [metaPixelId, posthogKey]);
  return null;
}
