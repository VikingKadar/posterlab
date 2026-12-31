import type Stripe from "stripe";
import { isJobId } from "@/lib/ids";
import { findJobByCheckoutSession, readJob } from "@/lib/jobs";
import { hasPaymentHold, holdPayment } from "@/lib/payment-hold";
import { parseOrderSelection, quoteOrder, selectionEquals, type OrderSelection } from "@/lib/product";
import { shippingFromStripeFields } from "@/lib/shipping";
import type { OrderAmounts, PreviewJob } from "@/lib/types";

function cents(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function reconcile(session: Stripe.Checkout.Session, job: PreviewJob, selection: OrderSelection): OrderAmounts | null {
  const prior = job.paidSessions?.find(p => p.sessionId === session.id);
  const own = job.checkout?.sessionId === session.id ? job.checkout : undefined;
  const frozen = prior ?? own ?? job.previousQuotes?.find(p => p.sessionId === session.id);
  if (frozen && !selectionEquals(frozen.selection, selection)) return null;
  // Legacy stale tabs have no local snapshot. Signed metadata alone cannot set a price.
  const catalog = quoteOrder(selection);
  const subtotalCents = frozen?.amounts?.subtotalCents ?? frozen?.amountCents ?? catalog.amountCents;
  const recorded = session.metadata?.order_total_cents;
  if (!cents(subtotalCents) || !subtotalCents || (recorded !== undefined && recorded !== String(subtotalCents))) return null;
  if (session.amount_subtotal !== undefined && session.amount_subtotal !== subtotalCents) return null;
  const details = session.total_details;
  if (details && (details.amount_discount !== 0 || !cents(details.amount_tax) ||
      !(details.amount_shipping === null || cents(details.amount_shipping)))) return null;
  const taxCents = details?.amount_tax ?? 0;
  const shippingCents = details?.amount_shipping ?? 0;
  // This checkout supports USD with additive taxes and shipping only. Do not infer
  // a tax from an unexplained difference, accept discounts, or double-count tax.
  if (!cents(session.amount_total) || session.amount_total !== subtotalCents + taxCents + shippingCents ||
      ((taxCents || shippingCents) && session.amount_subtotal !== subtotalCents) ||
      (selection.digitalOnly && shippingCents !== 0)) return null;
  if (prior && (prior.amountCents !== session.amount_total ||
      (prior.amounts && (prior.amounts.taxCents !== taxCents || prior.amounts.shippingCents !== shippingCents)))) return null;

  // Without a saved split, a historical mixed bundle cannot be priced by guessing a file price.
  const physicalCents = frozen?.amounts?.physicalCents ?? (selection.digitalOnly ? 0 :
    !selection.digitalBump ? subtotalCents : subtotalCents === catalog.amountCents
      ? Math.round(catalog.arteloUnitPriceDollars * catalog.frameCount * 100) : null);
  if (!cents(physicalCents) || physicalCents > subtotalCents ||
      (selection.digitalOnly ? physicalCents !== 0 : !physicalCents ||
        (selection.digitalBump ? physicalCents >= subtotalCents : physicalCents !== subtotalCents))) return null;
  return { subtotalCents, physicalCents, shippingCents, taxCents };
}

/** For paid, signature-verified Checkout sessions only. Shared by both dispatch paths. */
export async function assessPaidCheckout(session: Stripe.Checkout.Session) {
  async function reject(reason: Parameters<typeof holdPayment>[1]) {
    await holdPayment(session, reason);
    return { ok: false as const, retry: false as const, error: "PAYMENT_UNDER_REVIEW" };
  }
  if (session.payment_status !== "paid") return { ok: false as const, retry: false as const, error: "NOT_PAID" };
  if (await hasPaymentHold(session.id)) return reject("RECEIPT_CONFLICT");
  const meta = session.metadata ?? {};
  const previewId = meta.preview_id ?? meta.previewId;
  if (!previewId || !isJobId(previewId) ||
      (session.client_reference_id != null && session.client_reference_id !== previewId)) return reject("UNKNOWN_PREVIEW");
  if (session.currency?.toLowerCase() !== "usd") return reject("CURRENCY");
  const indexed = await findJobByCheckoutSession(session.id);
  if (indexed && indexed.id !== previewId) return reject("RECEIPT_CONFLICT");
  const job = await readJob(previewId);
  if (!job) return reject("UNKNOWN_PREVIEW");
  if (job.paymentHold) return reject("RECEIPT_CONFLICT");
  if (!job.checkout || job.checkout.mode !== "stripe" || job.status !== "ready" ||
      !job.preview || !job.originalPreview) return reject("ORDER_UNAVAILABLE");
  let selection: OrderSelection;
  try {
    if (!meta.frame || !meta.pack || !meta.digital_bump || (meta.style && meta.style !== job.styleId)) {
      return reject("INVALID_SELECTION");
    }
    selection = parseOrderSelection(meta);
    if (selection.digitalOnly && (meta.pack !== "single" || ["true", "1"].includes(meta.digital_bump))) {
      return reject("INVALID_SELECTION");
    }
  } catch {
    return reject("INVALID_SELECTION");
  }
  const amounts = reconcile(session, job, selection);
  if (!amounts || session.amount_total == null) return reject("PRICE");
  const details = session.collected_information?.shipping_details;
  let shipping;
  try {
    shipping = shippingFromStripeFields({
      name: details?.name || session.customer_details?.name,
      email: session.customer_details?.email, phone: session.customer_details?.phone, address: details?.address,
    });
  } catch {
    return reject("INCOMPLETE_SHIPPING");
  }
  return {
    ok: true as const, previewId, selection, shipping, amounts, amountCents: session.amount_total,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
    eventId: meta.event_id,
  };
}
