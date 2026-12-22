import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import { fulfillPaidPreview, type FulfillmentResult } from "@/lib/fulfillment";
import { readJob, writeJob } from "@/lib/jobs";
import { parseOrderSelection, quoteOrder, selectionEquals } from "@/lib/product";
import { shippingFromStripeFields } from "@/lib/shipping";
import { getStyle } from "@/lib/styles";
import { dispatchTrackingEvent, newEventId } from "@/lib/tracking";
import { sanitizeAttribution, type Attribution } from "@/lib/tracking-events";
import type { PreviewJob } from "@/lib/types";
import { assertLiveReady } from "@/server/env-guard";

export type CheckoutTrackingContext = {
  ip?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
};

export type CheckoutResponse = {
  url: string;
  mode: "stripe" | "mock";
  sessionId: string;
  eventId: string;
  isNew: boolean;
  amountCents: number;
  valueDollars: number;
  currency: "USD";
  items: string[];
  frame: "black" | "oak";
  pack: "single" | "two_pack";
  digital_bump: boolean;
};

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

function stripeMetadata(
  job: PreviewJob,
  eventId: string,
  amountCents: number,
  attribution: Attribution,
): Record<string, string> {
  const selection = job.checkout!.selection;
  const metadata: Record<string, string> = {
    preview_id: job.id,
    style: job.styleId,
    frame: selection.frame,
    pack: selection.pack,
    digital_bump: String(selection.digitalBump),
    event_id: eventId,
    order_total_cents: String(amountCents),
  };
  for (const [key, value] of Object.entries(attribution)) {
    if (value !== undefined && value !== null) metadata[key] = String(value).slice(0, 500);
  }
  return metadata;
}

/**
 * Creates a Stripe Checkout Session for the chosen locked tier, or a local mock session
 * when STRIPE_SECRET_KEY is absent. Prices are always computed on the server.
 */
export async function createCheckoutForPreview(input: {
  previewId: string;
  origin: string;
  selection?: unknown;
  attribution?: unknown;
  trackingContext?: CheckoutTrackingContext;
}): Promise<CheckoutResponse> {
  const job = await readJob(input.previewId);
  if (!job) throw new AppError("Preview not found.", 404);
  if (job.status !== "ready") throw new AppError("The preview is not ready to order.", 409);
  if (job.paidAt) throw new AppError("This preview is already paid.", 409);

  const selection = parseOrderSelection(input.selection ?? job.checkout?.selection ?? {});
  const style = getStyle(job.styleId);
  const quote = quoteOrder(selection, style?.name);
  const attribution = sanitizeAttribution(input.attribution);
  const base = input.origin.replace(/\/$/, "");

  if (
    job.checkout?.url &&
    job.checkout.eventId &&
    job.checkout.selection &&
    selectionEquals(job.checkout.selection, selection) &&
    job.checkout.amountCents === quote.amountCents
  ) {
    return {
      url: job.checkout.url,
      mode: job.checkout.mode,
      sessionId: job.checkout.sessionId,
      eventId: job.checkout.eventId,
      isNew: false,
      amountCents: quote.amountCents,
      valueDollars: quote.valueDollars,
      currency: "USD",
      items: quote.itemNames,
      frame: selection.frame,
      pack: selection.pack,
      digital_bump: selection.digitalBump,
    };
  }

  const eventId = newEventId();
  const previousStripeSessionId = job.checkout?.mode === "stripe" ? job.checkout.sessionId : undefined;
  job.checkout = {
    mode: "mock",
    sessionId: `mock_cs_${job.id}`,
    url: `${base}/checkout/mock?preview=${encodeURIComponent(job.id)}`,
    eventId,
    selection,
    amountCents: quote.amountCents,
    tracking: input.trackingContext,
  };

  const secret = process.env.STRIPE_SECRET_KEY;
  if (secret) {
    assertStripeKeyIsTest(secret);
    if (secret.startsWith("sk_live_")) assertLiveReady(process.env);
    const stripe = new Stripe(secret);
    // When the customer changes frame/pack/digital, close the previous open session so an
    // older tab cannot later check out against a stale order. Ignore already-expired/paid.
    if (previousStripeSessionId) {
      try {
        await stripe.checkout.sessions.expire(previousStripeSessionId);
      } catch {
        // already expired or completed — nothing to close
      }
    }
    const metadata = stripeMetadata(job, eventId, quote.amountCents, attribution);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/preview/${job.id}`,
      client_reference_id: job.id,
      billing_address_collection: "auto",
      shipping_address_collection: { allowed_countries: ["US"] },
      metadata,
      line_items: quote.lines.map((line) => ({
        quantity: line.quantity,
        price_data: {
          currency: "usd",
          unit_amount: line.unitAmountCents,
          product_data: { name: line.name },
        },
      })),
    });
    if (!session.url) throw new AppError("Stripe did not return a checkout URL.", 502);
    job.checkout = {
      mode: "stripe",
      sessionId: session.id,
      url: session.url,
      eventId,
      selection,
      amountCents: quote.amountCents,
      tracking: input.trackingContext,
    };
  }

  job.updatedAt = new Date().toISOString();
  await writeJob(job);

  if (job.checkout.mode === "stripe") {
    await dispatchTrackingEvent({
      event: "checkout_started",
      eventId,
      distinctId: job.visitorId || job.sessionId,
      properties: {
        value: quote.valueDollars,
        currency: "USD",
        items: quote.itemNames,
        frame: selection.frame,
        pack: selection.pack,
        digital_bump: selection.digitalBump,
      },
      url: `${base}/preview/${job.id}`,
      attribution,
      userData: {
        visitorId: job.visitorId || job.sessionId,
        ip: input.trackingContext?.ip,
        userAgent: input.trackingContext?.userAgent,
        fbp: input.trackingContext?.fbp,
        fbc: input.trackingContext?.fbc,
      },
    });
  }

  return {
    url: job.checkout.url,
    mode: job.checkout.mode,
    sessionId: job.checkout.sessionId,
    eventId,
    isNew: true,
    amountCents: quote.amountCents,
    valueDollars: quote.valueDollars,
    currency: "USD",
    items: quote.itemNames,
    frame: selection.frame,
    pack: selection.pack,
    digital_bump: selection.digitalBump,
  };
}

export async function onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<FulfillmentResult> {
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    return { ok: false, retry: false, error: "Payment is not complete yet." };
  }
  // Never fall back to mock Artelo/Topaz/Gemini when a live Stripe payment arrives.
  const isLive =
    session.livemode === true ||
    session.id.startsWith("cs_live_") ||
    (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live_");
  if (isLive) {
    try {
      assertLiveReady(process.env);
    } catch (error) {
      return {
        ok: false,
        retry: false,
        error: error instanceof Error ? error.message : "Live checkout is blocked.",
      };
    }
  }

  const meta = session.metadata ?? {};
  const previewId = meta.preview_id ?? meta.previewId;
  if (!previewId) return { ok: false, retry: false, error: "Checkout is missing a preview." };
  const job = await readJob(previewId);
  if (!job) return { ok: false, retry: false, error: "Unknown preview." };
  // Every paid session is persisted, even when the customer paid an older tab after
  // opening a newer checkout. The mismatch is logged, never silently dropped.
  if (!job.checkout) {
    return { ok: false, retry: false, error: "This preview has no checkout record." };
  }
  if (job.checkout.sessionId !== session.id) {
    console.error(
      `[checkout] paid session ${session.id} differs from the open checkout ${job.checkout.sessionId} for preview ${previewId}; still recording the paid order.`,
    );
  }
  let selection;
  try {
    selection = parseOrderSelection({
      frame: meta.frame ?? job.checkout.selection.frame,
      pack: meta.pack ?? job.checkout.selection.pack,
      digital_bump: meta.digital_bump ?? String(job.checkout.selection.digitalBump),
    });
  } catch {
    return { ok: false, retry: false, error: "Checkout metadata has an invalid product selection." };
  }
  const quote = quoteOrder(selection, getStyle(job.styleId)?.name);
  if (session.amount_total !== quote.amountCents || (session.currency ?? "").toLowerCase() !== "usd") {
    return { ok: false, retry: false, error: "Checkout amount does not match the locked Posterlab price." };
  }
  // Do NOT reject against the saved open-checkout selection: the customer may have paid an
  // older tab before opening a newer one. Trust the verified Stripe session's own metadata.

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
    selection,
    amountCents: quote.amountCents,
  });
}
