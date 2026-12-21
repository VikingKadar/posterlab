/** PR #3 falls back to mocks when a key is missing. With live Stripe that means paid orders that are never printed. */
export function assertLiveReady(env: Record<string, string | undefined>): void {
  if (!env.STRIPE_SECRET_KEY?.startsWith("sk_live_")) return;
  const required = [
    "STRIPE_WEBHOOK_SECRET", "GEMINI_API_KEY", "TOPAZ_API_KEY", "ARTELO_API_KEY", "PRINT_URL_SIGNING_SECRET",
    "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "QSTASH_TOKEN", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY",
    "BLOB_READ_WRITE_TOKEN", "TURNSTILE_SECRET_KEY", "CRON_SECRET", "META_CAPI_ACCESS_TOKEN", "NEXT_PUBLIC_META_PIXEL_ID",
  ];
  const missing = required.filter((k) => !env[k]);
  if (env.ARTELO_ALLOW_LIVE_ORDERS !== "true") missing.push("ARTELO_ALLOW_LIVE_ORDERS=true");
  if (missing.length) throw new Error(`Live checkout is blocked. Missing: ${missing.join(", ")}`);
}
