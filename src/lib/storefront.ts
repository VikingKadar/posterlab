import { integrationStatus } from "@/lib/env";

// Production alone isn't approval to list a product or hide a staging warning.
export function publicStorefront(status = integrationStatus()) {
  return process.env.POSTERLAB_STOREFRONT_LIVE === "true" &&
    process.env.VERCEL_ENV !== "preview" &&
    status.image === "gemini" && status.payments === "live" && status.printer === "live" &&
    process.env.ALLOW_LIVE_STRIPE === "true";
}
