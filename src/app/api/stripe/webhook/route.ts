import { Client } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { publicOrigin } from "@/lib/env";
import { posterlabOrderId } from "@/lib/ids";
import { assessPaidCheckout } from "@/lib/paid-checkout";
import { holdPayment } from "@/lib/payment-hold";
import { constructStripeEvent, onCheckoutCompleted, persistPaidSessionForDurableQueue } from "@/lib/stripe-checkout";
import { recordPaidOrder } from "@/server/fulfillment-steps";
import { assertLiveReady } from "@/server/env-guard";
import type { RedisLike } from "@/server/redis";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function durableQueueConfigured(): boolean {
  return Boolean(process.env.QSTASH_TOKEN && process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "STRIPE_WEBHOOK_SECRET is not set." }, { status: 500 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });
  }
  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = constructStripeEvent(rawBody, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true });
  }
  const session = event.data.object as Stripe.Checkout.Session;
  const live = Boolean(event.livemode || session.livemode || session.id.startsWith("cs_live_"));
  if (live !== Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_"))) {
    return NextResponse.json({ error: "PAYMENT_MODE_MISMATCH" }, { status: 503 });
  }
  if (live) {
    try { assertLiveReady(process.env); }
    catch { return NextResponse.json({ error: "LIVE_CHECKOUT_BLOCKED" }, { status: 503 }); }
    if (process.env.ALLOW_LIVE_STRIPE !== "true") return NextResponse.json({ error: "LIVE_CHECKOUT_BLOCKED" }, { status: 503 });
  }
  if (session.payment_status !== "paid") {
    return NextResponse.json({ received: true });
  }

  const useDurableQueue = durableQueueConfigured();
  if ((live || process.env.NODE_ENV === "production") && !useDurableQueue) {
    return NextResponse.json({ error: "QSTASH_NOT_CONFIGURED" }, { status: 503 });
  }

  if (useDurableQueue) {
    const checked = await assessPaidCheckout(session);
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
    const { previewId } = checked;
    const persisted = await persistPaidSessionForDurableQueue({
      ...checked, sessionId: session.id,
      paidAt: new Date(event.created * 1000).toISOString(),
    });
    if (!persisted.ok) {
      await holdPayment(session, persisted.error === "RECEIPT_CONFLICT" ? "RECEIPT_CONFLICT" : "ORDER_UNAVAILABLE");
      return NextResponse.json({ error: "PAYMENT_UNDER_REVIEW" }, { status: 400 });
    }
    if (!persisted.enqueue) return NextResponse.json({ received: true }); // second paid or duplicate: no print job

    const redis = Redis.fromEnv() as unknown as RedisLike;
    await recordPaidOrder(redis, {
      orderId: posterlabOrderId(previewId),
      checkoutSessionId: session.id,
      previewId,
      paidAtUnix: Math.floor(Date.parse(persisted.paidAt!) / 1000),
      paymentIntentId: persisted.paymentIntentId,
    });
    const qstash = new Client({ token: process.env.QSTASH_TOKEN! });
    await qstash.publishJSON({
      url: `${publicOrigin()}/api/jobs/fulfill`,
      body: { checkoutSessionId: session.id, phase: "prepare" },
      deduplicationId: `fulfill-${session.id}`,
      retries: 5,
      failureCallback: `${publicOrigin()}/api/jobs/alert`,
    });
    return NextResponse.json({ received: true });
  }

  // Local dev/test without QStash: fulfil synchronously.
  const result = await onCheckoutCompleted(session);
  if (!result.ok) {
    if (result.retry) return NextResponse.json({ error: "PAYMENT_RETRY" }, { status: 500 });
    if (result.error !== "PAYMENT_UNDER_REVIEW") await holdPayment(session, "ORDER_UNAVAILABLE");
    return NextResponse.json({ error: "PAYMENT_UNDER_REVIEW" }, { status: 400 });
  }
  return NextResponse.json({ received: true });
}
