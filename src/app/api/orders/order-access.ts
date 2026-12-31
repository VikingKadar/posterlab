import { isPrimaryPayment, purchasedFilesAvailable } from "@/lib/jobs";
import type { PreviewJob } from "@/lib/types";

/** Recheck the session itself, even if a stale checkout index still points here. */
export function ownsActiveOrder(job: PreviewJob, sessionId: string): boolean {
  return isPrimaryPayment(job, sessionId) && purchasedFilesAvailable(job) && !job.refundRequestedAt &&
    !job.cancelledAt && job.fulfillmentStatus !== "cancelled";
}

export function canCancelOrder(job: PreviewJob, sessionId: string, now = Date.now()): boolean {
  if (!isPrimaryPayment(job, sessionId) || job.cancelledAt || job.fulfillmentStatus === "cancelled" ||
      !job.checkout || job.artelo || job.checkout.selection.digitalOnly) return false;
  const age = now - Date.parse(job.paidAt ?? "");
  return age >= 0 && age < 60 * 60 * 1000;
}
