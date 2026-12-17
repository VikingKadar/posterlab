import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import { fulfillPaidPreview, type FulfillmentResult } from "@/lib/fulfillment";
import { readJob, writeJob } from "@/lib/jobs";
import { PRODUCT } from "@/lib/product";
import { shippingFromStripeFields } from "@/lib/shipping";
import { getStyle } from "@/lib/styles";

export function assertStripeKeyIsTest(key: string): void {
  if (key.startsWith("sk_live") && process.env.ALLOW_LIVE_STRIPE !== "true") {
    throw new AppError("Live Stripe keys are blocked. Use an sk_test_ key.", 400);
  }
  if (!key.startsWith("sk_test_") && !key.startsWith("sk_live_")) {
    throw new AppError("STRIPE_SECRET_KEY should be a Stripe secret key.", 400);
  }
}

export function constructStripeEvent(payload: string, signature: string, secret: string): Stripe.Event {
  const stripe = new Stripe("sk_test_webhook_verifier");
  return stripe.webhooks.constructEvent(payload, signature, secret);
}

export async function createCheckoutForPreview(input: {
  previewId: string;
  origin: string;
}): Promise<{ url: string; mode: "stripe" | "mock"; sessionId: string }> {
  const job = await readJob(input.previewId);
  if (!job) throw new AppError("Preview not found.", 404);
  if (job.status !== "ready") throw new AppError("The preview is not ready to order.", 409);
  if (job.paidAt) throw new AppError("This preview is already paid.", 409);
  if (job.checkout?.url) {
    return {
      url: job.checkout.url,
      mode: job.checkout.mode,
      sessionId: job.checkout.sessionId,
    };
  }

  const style = getStyle(job.styleId);
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    const sessionId = `mock_cs_${job.id}`;
    const url = `${input.origin}/checkout/mock?preview=${job.id}`;
    job.checkout = { mode: "mock", sessionId, url };
    job.updatedAt = new Date().toISOString();
    await writeJob(job);
    return { url, mode: "mock", sessionId };
  }

  assertStripeKeyIsTest(secret);
  const stripe = new Stripe(secret);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    success_url: `${input.origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.origin}/preview/${job.id}`,
    shipping_address_collection: { allowed_countries: ["US"] },
    metadata: { previewId: job.id },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: PRODUCT.priceCents,
          product_data: {
            name: PRODUCT.name,
            description: `${style?.name ?? "Custom portrait"} · AI-created, printed and framed. ${PRODUCT.shippingLabel}.`,
          },
        },
      },
    ],
  });
  if (!session.url) throw new AppError("Stripe did not return a checkout URL.", 502);
  job.checkout = { mode: "stripe", sessionId: session.id, url: session.url };
  job.updatedAt = new Date().toISOString();
  await writeJob(job);
  return { url: session.url, mode: "stripe", sessionId: session.id };
}

export async function onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<FulfillmentResult> {
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    return {
      ok: false,
      retry: false,
      error: "Payment is not complete yet.",
    };
  }
  const previewId = session.metadata?.previewId;
  if (!previewId) return { ok: false, retry: false, error: "Checkout is missing a preview." };

  const shippingDetails = session.collected_information?.shipping_details;
  let shipping;
  try {
    shipping = shippingFromStripeFields({
      name: shippingDetails?.name || session.customer_details?.name,
      email: session.customer_details?.email,
      phone: session.customer_details?.phone,
      address: shippingDetails?.address,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Shipping address was incomplete.";
    return { ok: false, retry: false, error: message };
  }

  return fulfillPaidPreview({
    previewId,
    stripeSessionId: session.id,
    shipping,
    checkoutMode: "stripe",
    paidAt: new Date().toISOString(),
  });
}
