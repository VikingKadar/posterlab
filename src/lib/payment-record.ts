import type { CheckoutRecord, PaidSession, PreviewJob, ShippingAddress } from "@/lib/types";
import { isPrimaryPayment } from "@/lib/jobs";

type VerifiedPayment = PaidSession & {
  mode: CheckoutRecord["mode"];
  shipping: ShippingAddress;
  eventId?: string;
  tracking?: CheckoutRecord["tracking"];
};

/** Only call under the preview lock. The first receipt owns the order even after a refund. */
export function applyVerifiedPayment(job: PreviewJob, payment: VerifiedPayment): "first" | "resume" | "stop" {
  const { sessionId, selection, amountCents, paidAt, paymentIntentId } = payment;
  const receipt: PaidSession = { sessionId, selection, amountCents, amounts: payment.amounts, paidAt, paymentIntentId };
  if (job.paidAt) {
    const receipts = job.paidSessions ?? [];
    const existing = receipts.find((item) => item.sessionId === sessionId);
    if (!isPrimaryPayment(job, sessionId)) {
      if (!existing) job.paidSessions = [...receipts, { ...receipt, needsReview: true }];
      else if (!existing.paymentIntentId && paymentIntentId) existing.paymentIntentId = paymentIntentId;
      job.needsReview = true;
      return "stop";
    }
    if (!existing && job.checkout) {
      job.paidSessions = [...receipts, { sessionId, paidAt: job.paidAt, amountCents: job.checkout.amountCents,
        selection: job.checkout.selection, amounts: job.checkout.amounts, paymentIntentId: job.paymentIntentId }];
    }
    return job.cancelledAt || job.refundRequestedAt || job.fulfillmentStatus === "cancelled" ? "stop" : "resume";
  }

  const own = job.checkout?.sessionId === sessionId ? job.checkout : undefined;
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
