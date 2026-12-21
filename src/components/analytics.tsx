"use client";

import { useEffect } from "react";
import { initMetaPixel, trackLandingViewOnce } from "@/lib/tracking-client";

/**
 * Loads Meta Pixel (if configured) and sends the canonical landing_view once per
 * browser tab. PostHog and Meta CAPI are sent by /api/tracking with the same event_id.
 */
export function Analytics({ metaPixelId }: { metaPixelId: string }) {
  useEffect(() => {
    initMetaPixel(metaPixelId);
    trackLandingViewOnce();
  }, [metaPixelId]);
  return null;
}
