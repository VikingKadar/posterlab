/** Only run the extended catalog with the local photo effect and local test checkout. */
const externalServices = [
  "GEMINI_API_KEY", "TOPAZ_API_KEY", "STRIPE_SECRET_KEY", "ARTELO_API_KEY", "RESEND_API_KEY",
  "TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "BLOB_READ_WRITE_TOKEN",
  "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "QSTASH_TOKEN", "R2_ACCESS_KEY_ID",
  "META_CAPI_ACCESS_TOKEN", "NEXT_PUBLIC_POSTHOG_KEY", "NEXT_PUBLIC_META_PIXEL_ID",
] as const;

export function flowsEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.POSTERLAB_FLOWS === "1" && !env.VERCEL && env.POSTERLAB_STUDIO !== "1" &&
    env.NEXT_PUBLIC_ALLOW_INDEXING !== "true" && env.POSTERLAB_STOREFRONT_LIVE !== "true" &&
    env.OPTIONAL_MEASUREMENT_ENABLED !== "true" && env.ARTELO_ALLOW_LIVE_ORDERS !== "true" &&
    env.ORDER_EMAIL_ENABLED !== "true" && env.META_CAPI_ENABLED !== "true" &&
    externalServices.every(key => !env[key]);
}
