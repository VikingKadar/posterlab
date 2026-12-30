import type { MatchContext } from "./meta-capi";

const MAX_VALUE = 500; // Stripe: 50 keys, 40-character keys, 500-character values

/** Only the payment and product references belong in Stripe. */
export function toStripeMetadata(input: {
  checkoutRef: string; previewId: string; style: string; frame: string; pack: string; digitalBump: boolean;
  totalCents: number; ctx: MatchContext; attribution: Record<string, string | undefined>;
}): Record<string, string> {
  const raw: Record<string, string | undefined> = {
    checkout_ref: input.checkoutRef, preview_id: input.previewId, style: input.style, frame: input.frame,
    pack: input.pack, digital_bump: String(input.digitalBump), order_total_cents: String(input.totalCents),
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (v && k.length <= 40 && v.length <= MAX_VALUE) out[k] = v;
  if (Object.keys(out).length > 50) throw new Error("Stripe metadata allows at most 50 keys");
  return out;
}
