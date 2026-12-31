import type { CheckoutRecord, OrderAmounts, PaidSession, PreviewJob, ShippingAddress } from "@/lib/types";
import { isPrimaryPayment } from "@/lib/jobs";
import { selectionEquals } from "@/lib/product";

type VerifiedPayment = PaidSession & {
  mode: CheckoutRecord["mode"];
  shipping: ShippingAddress;
  eventId?: string;
  tracking?: CheckoutRecord["tracking"];
};

function sameSplit(a: OrderAmounts, b: OrderAmounts) {
  return a.subtotalCents === b.subtotalCents && a.physicalCents === b.physicalCents &&
    a.taxCents === b.taxCents && a.shippingCents === b.shippingCents;
}

/** Recheck under the preview lock. Two deliveries can both pass the earlier unlocked assessment. */
export function applyVerifiedPayment(job: PreviewJob, payment: VerifiedPayment): "first" | "resume" | "stop" | "conflict" {
  const { sessionId, selection, amountCents, paidAt } = payment;
  const receipts = job.paidSessions ?? [];
  const existing = receipts.find((item) => item.sessionId === sessionId);
  const own = job.checkout?.sessionId === sessionId ? job.checkout : undefined;
  const paidCheckout = job.paidAt ? own : undefined;
  if ((!job.paidAt && receipts.length) || (own && own.mode !== payment.mode)) return "conflict";

  // Compare only evidence for this session. A second charge has its own intent and amount.
  const intents = [payment.paymentIntentId, existing?.paymentIntentId, paidCheckout && job.paymentIntentId].filter(Boolean);
  const amounts = payment.amounts ?? existing?.amounts ?? paidCheckout?.amounts;
  if (new Set(intents).size > 1 || (amounts &&
      amounts.subtotalCents + amounts.shippingCents + amounts.taxCents !== amountCents)) return "conflict";
  for (const saved of [existing, paidCheckout]) {
    if (saved && (saved.amountCents !== amountCents || !selectionEquals(saved.selection, selection) ||
        (saved.amounts && amounts && !sameSplit(saved.amounts, amounts)))) return "conflict";
  }
  if (!existing && !paidCheckout) {
    // An open quote contains merchandise only. Shipping and tax can arrive with the payment.
    const quote = own ?? job.previousQuotes?.find((item) => item.sessionId === sessionId);
    if (quote && (!selectionEquals(quote.selection, selection) ||
        quote.amountCents !== (amounts?.subtotalCents ?? amountCents) ||
        (quote.amounts && amounts && quote.amounts.physicalCents !== amounts.physicalCents))) return "conflict";
  }

  // Only after every comparison succeeds may we repair missing legacy fields.
  const paymentIntentId = intents[0];
  const receipt: PaidSession = { sessionId, selection, amountCents, amounts, paidAt, paymentIntentId };
  if (job.paidAt) {
    if (existing) {
      if (!existing.amounts && amounts) existing.amounts = amounts;
      if (!existing.paymentIntentId && paymentIntentId) existing.paymentIntentId = paymentIntentId;
    }
    if (!isPrimaryPayment(job, sessionId)) {
      if (!existing) job.paidSessions = [...receipts, { ...receipt, needsReview: true }];
      job.needsReview = true;
      return "stop";
    }
    if (paidCheckout && !paidCheckout.amounts && amounts) paidCheckout.amounts = amounts;
    if (!job.paymentIntentId && paymentIntentId) job.paymentIntentId = paymentIntentId;
    if (!existing) job.paidSessions = [...receipts, { ...receipt, paidAt: job.paidAt }];
    return job.cancelledAt || job.refundRequestedAt || job.fulfillmentStatus === "cancelled" ? "stop" : "resume";
  }

  if (!own && job.checkout?.mode === "stripe") {
    // An older tab won. The displaced quote may itself have a payment in flight.
    const old = job.checkout;
    const previous = (job.previousQuotes ?? []).filter(q => q.sessionId !== sessionId && q.sessionId !== old.sessionId);
    job.previousQuotes = [...previous, {
      sessionId: old.sessionId, selection: old.selection, amountCents: old.amountCents, amounts: old.amounts,
    }].slice(-20);
  }
  if (!own) delete job.attribution;
  job.paidAt = paidAt;
  job.paymentIntentId = paymentIntentId ?? null;
  job.shipping = payment.shipping;
  job.paidSessions = [receipt];
  job.checkout = {
    mode: payment.mode, sessionId, selection, amountCents, amounts: payment.amounts,
    url: own?.url ?? "",
    eventId: own?.eventId || payment.eventId || "",
    privacyRef: own?.privacyRef,
  };
  job.fulfillmentStatus = "generating";
  return "first";
}
