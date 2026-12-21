import type { MatchContext } from "./meta-capi";

const MAX_VALUE = 500; // Stripe: 50 keys, 40-character keys, 500-character values

/**
 * The full context is stored in Redis under checkout_ref. Stripe metadata is the fallback copy.
 * An over-long value is left out instead of truncated: a cut fbclid is an invalid click ID.
 */
export function toStripeMetadata(input: {
  checkoutRef: string; previewId: string; style: string; frame: string; pack: string; digitalBump: boolean;
  totalCents: number; ctx: MatchContext; attribution: Record<string, string | undefined>;
}): Record<string, string> {
  const raw: Record<string, string | undefined> = {
    checkout_ref: input.checkoutRef, preview_id: input.previewId, style: input.style, frame: input.frame,
    pack: input.pack, digital_bump: String(input.digitalBump), order_total_cents: String(input.totalCents),
    fbp: input.ctx.fbp, fbc: input.ctx.fbc, client_ip: input.ctx.ip, client_ua: input.ctx.userAgent,
    visitor_id: input.ctx.visitorId, source_url: input.ctx.sourceUrl,
    ...input.attribution,
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (v && k.length <= 40 && v.length <= MAX_VALUE) out[k] = v;
  if (Object.keys(out).length > 50) throw new Error("Stripe metadata allows at most 50 keys");
  return out;
}

export function contextFromMetadata(m: Record<string, string> | null | undefined): MatchContext {
  return { fbp: m?.fbp, fbc: m?.fbc, ip: m?.client_ip, userAgent: m?.client_ua, visitorId: m?.visitor_id, sourceUrl: m?.source_url };
}
