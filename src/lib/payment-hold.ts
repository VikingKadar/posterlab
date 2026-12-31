import { mkdir, readFile, writeFile } from "node:fs/promises";
import { getJobStore, RedisJobStore } from "@/lib/job-store";
import { resolveDataPath } from "@/lib/storage";
import { isJobId } from "@/lib/ids";
import { findJobByCheckoutSession, readJob, withJobLock, writeJob } from "@/lib/jobs";
import type Stripe from "stripe";

type HoldReason = "UNKNOWN_PREVIEW" | "INVALID_SELECTION" | "CURRENCY" | "PRICE" |
  "INCOMPLETE_SHIPPING" | "ORDER_UNAVAILABLE" | "RECEIPT_CONFLICT";

// Separate from the fulfillment ledger. A hold confers no right to files or printing.
// Keep only what is needed to reconcile against Stripe, never the webhook body.
function validSession(id: string) {
  return /^cs_[a-zA-Z0-9_]{1,197}$/.test(id);
}

export async function hasPaymentHold(sessionId: string): Promise<boolean> {
  if (!validSession(sessionId)) return false;
  const store = getJobStore();
  if (store instanceof RedisJobStore) return (await store.redis.get("payment-hold:" + sessionId)) != null;
  try {
    await readFile(resolveDataPath("payment-holds/" + sessionId + ".json"));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Call only for a verified paid event. Storage errors must reach the webhook for retry. */
export async function holdPayment(session: Stripe.Checkout.Session, reason: HoldReason) {
  if (!validSession(session.id)) throw new Error("INVALID_SESSION_ID");
  const previewId = session.metadata?.preview_id ?? session.metadata?.previewId;
  const receipt = {
    sessionId: session.id, reason, heldAt: new Date().toISOString(),
    previewId: previewId && isJobId(previewId) ? previewId : undefined,
    amountCents: session.amount_total, subtotalCents: session.amount_subtotal,
    currency: session.currency, taxCents: session.total_details?.amount_tax,
    shippingCents: session.total_details?.amount_shipping,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
  };
  const store = getJobStore();
  if (store instanceof RedisJobStore) {
    // Write the index first so a partial failure cannot strand an unlisted receipt.
    await store.redis.sadd("payment-holds", session.id);
    await store.redis.set("payment-hold:" + session.id, receipt, { nx: true });
  } else {
    await mkdir(resolveDataPath("payment-holds"), { recursive: true });
    try {
      await writeFile(resolveDataPath("payment-holds/" + session.id + ".json"), JSON.stringify(receipt),
        { flag: "wx", mode: 0o600 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  console.error("[checkout] Paid session held for reconciliation", reason);
  const indexed = await findJobByCheckoutSession(session.id);
  const id = indexed?.id ?? receipt.previewId;
  if (id) {
    await withJobLock(id, async () => {
      const job = await readJob(id);
      if (!job || job.paymentHold) return;
      if (indexed && job.checkout?.sessionId !== session.id &&
          !job.paidSessions?.some(p => p.sessionId === session.id)) return;
      // An unrelated second charge cannot supersede the first confirmed order.
      if (job.paidAt && job.checkout?.sessionId !== session.id) return;
      await writeJob({ ...job, paymentHold: true, needsReview: true, updatedAt: new Date().toISOString() });
    });
  }
}
