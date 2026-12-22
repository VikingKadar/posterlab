import { NextResponse } from "next/server";
import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, readJob, withJobLock, writeJob } from "@/lib/jobs";
import { getRedis } from "@/lib/redis";
import { cancelPaidOrder } from "@/server/fulfillment-steps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cancel a paid order within the 1-hour window (before Artelo submission) and refund it. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { sessionId?: string };
    const sessionId = body.sessionId ?? "";
    if (!sessionId || sessionId.length > 200) throw new AppError("Order not found.", 404);

    const job = await findJobByCheckoutSession(sessionId);
    if (!job || !job.paidAt) throw new AppError("Order not found.", 404);
    if (job.artelo) throw new AppError("Your portrait has already been sent to the printer.", 409);
    if (job.cancelledAt || job.fulfillmentStatus === "cancelled") {
      return NextResponse.json({ cancelled: true, refundId: job.refundId ?? null });
    }

    // Refund once, idempotently, under the job lock.
    const result = await withJobLock(job.id, async () => {
      const fresh = await readJob(job.id);
      if (!fresh || !fresh.paidAt) throw new AppError("Order not found.", 404);
      if (fresh.artelo) throw new AppError("Your portrait has already been sent to the printer.", 409);
      if (fresh.cancelledAt) return { refundId: fresh.refundId ?? null };

      let refundId: string;
      if (process.env.STRIPE_SECRET_KEY && fresh.checkout?.mode === "stripe") {
        if (!fresh.paymentIntentId) {
          throw new AppError("Missing Stripe payment intent for refund.", 500);
        }
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
        const refund = await stripe.refunds.create(
          { payment_intent: fresh.paymentIntentId },
          { idempotencyKey: `refund-${sessionId}` },
        );
        refundId = refund.id;
      } else {
        refundId = `refund_mock_${sessionId}`;
      }

      fresh.cancelledAt = new Date().toISOString();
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
