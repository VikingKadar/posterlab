/** Opt-in preview server only. Never mount a live service in this mode. */
export function studioEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.POSTERLAB_STUDIO === "1" &&
    env.NEXT_PUBLIC_ALLOW_INDEXING !== "true" &&
    !env.STRIPE_SECRET_KEY?.trim().startsWith("sk_live") &&
    env.ARTELO_ALLOW_LIVE_ORDERS !== "true";
}
