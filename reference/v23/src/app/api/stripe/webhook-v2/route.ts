// Test endpoint. Move this file to src/app/api/stripe/webhook/route.ts only when all four runners in api/jobs/fulfill are implemented.
import { Client } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { recordPaidOrder } from "@/server/fulfillment-steps";
import type { RedisLike } from "@/server/redis";

export const runtime = "nodejs";
export const maxDuration = 15;

const HANDLED = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

export async function POST(request: Request) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), request.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  if (!HANDLED.has(event.type)) return NextResponse.json({ received: true });
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") return NextResponse.json({ received: true });

  // Every PAID session is recorded, even when the visitor has since opened a newer checkout tab.
  const redis = Redis.fromEnv() as unknown as RedisLike;
  await recordPaidOrder(redis, {
    orderId: `PL-${session.id.slice(-12)}`,
    checkoutSessionId: session.id,
    previewId: session.metadata?.preview_id ?? "MISSING",
    paidAtUnix: event.created,
  });

  // Always publish, also for a duplicate: the first delivery may have stopped between the two calls.
  // A failure here throws, Stripe gets a 500 and retries.
  const qstash = new Client({ token: process.env.QSTASH_TOKEN! });
  await qstash.publishJSON({
    url: `${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/fulfill`,
    body: { checkoutSessionId: session.id },
    deduplicationId: `fulfill-${session.id}`,
    retries: 5,
    failureCallback: `${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/alert`,
  });
  return NextResponse.json({ received: true });
}
