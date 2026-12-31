import { NextResponse } from "next/server";
import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, isPrimaryPayment, paidSessionFor, readJob, withJobLock, writeJob } from "@/lib/jobs";
import { canCancelOrder } from "@/app/api/orders/order-access";
import { getRedis } from "@/lib/redis";
import { cancelPaidOrder } from "@/server/fulfillment-steps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cancel a paid order within the 1-hour window (before Artelo submission) and refund it. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { sessionId?: string };
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
    if (!sessionId || sessionId.length > 200) throw new AppError("Order not found.", 404);

    const job = await findJobByCheckoutSession(sessionId);
    if (!job || !isPrimaryPayment(job, sessionId)) throw new AppError("Order not found.", 404);

    // Refund once, idempotently, under the job lock.
    const result = await withJobLock(job.id, async () => {
      const fresh = await readJob(job.id);
      if (!fresh || !isPrimaryPayment(fresh, sessionId)) throw new AppError("Order not found.", 404);
      if (fresh.artelo) throw new AppError("Your portrait has already been sent to the printer.", 409);
      if (fresh.cancelledAt || fresh.fulfillmentStatus === "cancelled") return { refundId: fresh.refundId ?? null };
      if (fresh.checkout?.selection.digitalOnly) {
        throw new AppError("Please contact us for help with a digital purchase.", 409);
      }
      if (!canCancelOrder(fresh, sessionId)) {
        throw new AppError("The one-hour cancellation window has closed. Please contact us for help.", 409);
      }

      let refundId: string;
      if (fresh.checkout?.mode === "stripe") {
        if (!process.env.STRIPE_SECRET_KEY) {
          throw new AppError("We couldn't start your refund. Please contact us for help.", 503);
        }
        const recordedIntent = paidSessionFor(fresh, sessionId)?.paymentIntentId;
        if (!fresh.paymentIntentId || (recordedIntent && recordedIntent !== fresh.paymentIntentId)) {
          throw new AppError("We couldn't verify the payment. Please contact us for help.", 409);
        }
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 10000, maxNetworkRetries: 0 });
        // A crash after Stripe accepts the refund must never release the print job.
        // Any in-window retry reuses this payment's idempotency key.
        if (!fresh.refundRequestedAt) {
          fresh.refundRequestedAt = new Date().toISOString();
          await writeJob(fresh);
        }
        const refund = await stripe.refunds.create(
          { payment_intent: fresh.paymentIntentId },
          { idempotencyKey: `refund-${sessionId}` },
        );
        if (refund.status === "failed" || refund.status === "canceled") {
          delete fresh.refundRequestedAt;
          await writeJob(fresh);
          throw new AppError("We couldn't start your refund. Please contact us for help.", 502);
        }
        if (!refund.id) throw new AppError("We need to verify your cancellation. Please contact us.", 502);
        refundId = refund.id;
      } else if (fresh.checkout?.mode === "mock") {
        refundId = `refund_mock_${sessionId}`;
      } else {
        throw new AppError("We couldn't verify the payment. Please contact us for help.", 409);
      }

      fresh.cancelledAt = new Date().toISOString();
      delete fresh.refundRequestedAt;
      fresh.refundId = refundId;
      fresh.fulfillmentStatus = "cancelled";
      fresh.updatedAt = new Date().toISOString();
      await writeJob(fresh);
      return { refundId };
    });

    // Mark the durable Redis order cancelled so the QStash artelo phase skips it.
    const redis = getRedis();
    if (redis) {
      try {
        await cancelPaidOrder(redis, sessionId);
      } catch {
        // LOCK_BUSY: the prepare phase still holds the lock; the artelo phase re-reads cancelledAt.
      }
    }

    return NextResponse.json({ cancelled: true, refundId: result.refundId });
  } catch (error) {
    return jsonError(error);
  }
}
