import Stripe from "stripe";
import { applyVerifiedPayment } from "@/lib/payment-record";
import { AppError } from "@/lib/errors";
import { createId } from "@/lib/ids";
import { fulfillPaidPreview, type FulfillmentResult } from "@/lib/fulfillment";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { parseOrderSelection, quoteOrder, selectionEquals, type OrderSelection } from "@/lib/product";
import { shippingFromStripeFields } from "@/lib/shipping";
import { getStyle } from "@/lib/styles";
import { newEventId } from "@/lib/tracking";
import type { ShippingAddress } from "@/lib/types";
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
  previewId: string,
  styleId: string,
  selection: OrderSelection,
  eventId: string,
  amountCents: number,
): Record<string, string> {
  const metadata: Record<string, string> = {
    preview_id: previewId,
    style: styleId,
    frame: selection.frame,
    pack: selection.pack,
    digital_bump: String(selection.digitalBump),
    digital_only: String(Boolean(selection.digitalOnly)),
    event_id: eventId,
    order_total_cents: String(amountCents),
  };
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
  privacyRef?: string;
}): Promise<CheckoutResponse> {
  const initial = await readJob(input.previewId);
  if (!initial) throw new AppError("Preview not found.", 404);
  if (initial.status !== "ready") throw new AppError("The preview is not ready to order.", 409);
  if (initial.paidAt) throw new AppError("This preview is already paid.", 409);

  if (Date.parse(initial.deleteAfter) <= Date.now()) throw new AppError("Preview expired.", 410);
  const selection = parseOrderSelection(input.selection ?? initial.checkout?.selection ?? {});
  const style = getStyle(initial.styleId);
  const quote = quoteOrder(selection, style?.name);
  const base = input.origin.replace(/\/$/, "");

  if (
    initial.checkout?.url &&
    initial.checkout.eventId &&
    initial.checkout.selection &&
    selectionEquals(initial.checkout.selection, selection) &&
    initial.checkout.amountCents === quote.amountCents
  ) {
    if (initial.checkout.privacyRef && initial.checkout.privacyRef !== input.privacyRef) {
      // A shared or restored checkout must never inherit someone else's decision.
      await withJobLock(initial.id, async () => {
        const fresh = await readJob(initial.id);
        if (fresh?.checkout && !fresh.paidAt && fresh.checkout.sessionId === initial.checkout?.sessionId) {
          delete fresh.checkout.privacyRef;
          await writeJob(fresh);
        }
      });
    }
    return {
      url: initial.checkout.url,
      mode: initial.checkout.mode,
      sessionId: initial.checkout.sessionId,
      eventId: initial.checkout.eventId,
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
  // The event reference here is internal to the payment, separate from analytics.
  const previousStripeSessionId = initial.checkout?.mode === "stripe" ? initial.checkout.sessionId : undefined;

  // Create the Stripe session (or a mock) OUTSIDE the job lock so the webhook can still
  // complete while a slow checkout-session request is in flight.
  let mode: "mock" | "stripe" = "mock";
  // Keep the mock receipt credential independent of the preview URL.
  let sessionId = `mock_cs_${createId()}`;
  let sessionUrl = `${base}/checkout/mock?preview=${encodeURIComponent(initial.id)}`;
  const secret = process.env.STRIPE_SECRET_KEY;
  if (secret) {
    assertStripeKeyIsTest(secret);
    if (secret.startsWith("sk_live_")) assertLiveReady(process.env);
    const stripe = new Stripe(secret);
    if (previousStripeSessionId) {
      try {
        await stripe.checkout.sessions.expire(previousStripeSessionId);
      } catch {
        // already expired or completed — nothing to close
      }
    }
    const metadata = stripeMetadata(
      initial.id,
      initial.styleId,
      selection,
      eventId,
      quote.amountCents,
    );
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/preview/${initial.id}`,
      client_reference_id: initial.id,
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
    mode = "stripe";
    sessionId = session.id;
    sessionUrl = session.url;
  }

  // Persist under the job lock, re-reading fresh so a concurrent payment webhook is never clobbered.
  return withJobLock(input.previewId, async () => {
    const fresh = await readJob(input.previewId);
    if (!fresh) throw new AppError("Preview not found.", 404);
    if (fresh.paidAt) {
      // Another tab completed payment while we were creating this session: revoke it.
      if (mode === "stripe") {
        try {
          await new Stripe(secret!).checkout.sessions.expire(sessionId);
        } catch {
          // already paid or expired — the webhook owns this order now
        }
      }
      throw new AppError("This preview is already paid.", 409);
    }

    fresh.checkout = {
      mode,
      sessionId,
      url: sessionUrl,
      eventId,
      selection,
      amountCents: quote.amountCents,
      privacyRef: mode === "stripe" && sessionId.startsWith("cs_live_") ? input.privacyRef : undefined,
    };
    delete fresh.attribution;
    delete fresh.visitorId;
    fresh.updatedAt = new Date().toISOString();
    await writeJob(fresh);

    return {
      url: sessionUrl,
      mode,
      sessionId,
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
  });
}

export async function onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<FulfillmentResult> {
  if (session.payment_status !== "paid") {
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
    console.error("[checkout] Recording a payment from an older checkout.");
  }
  let selection;
  try {
    const own = job.checkout.sessionId === session.id ? job.checkout.selection : undefined;
    if (!own && (!meta.frame || !meta.pack || meta.digital_bump == null)) throw new Error("Missing paid selection");
    selection = parseOrderSelection({
      frame: meta.frame ?? own?.frame,
      pack: meta.pack ?? own?.pack,
      digital_bump: meta.digital_bump ?? String(Boolean(own?.digitalBump)),
      digital_only: meta.digital_only ?? String(Boolean(own?.digitalOnly)),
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
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
    eventId: meta.event_id,
    paidAt: new Date().toISOString(),
    selection,
    amountCents: quote.amountCents,
  });
}

/**
 * Persists a verified paid Stripe session for the durable QStash path (no synchronous
 * fulfillment). Acquires the job lock, re-reads fresh, and records paidAt/shipping/
 * paidSessions/checkout/fulfillmentStatus. A second distinct paid session is marked
 * needsReview and never enqueued. Only the original order may resume on retry.
 */
export async function persistPaidSessionForDurableQueue(input: {
  previewId: string;
  sessionId: string;
  shipping: ShippingAddress;
  selection: OrderSelection;
  amountCents: number;
  paidAt: string;
  paymentIntentId?: string | null;
  eventId?: string;
  tracking?: CheckoutTrackingContext;
}): Promise<{ ok: boolean; enqueue: boolean; error?: string; paidAt?: string; paymentIntentId?: string | null }> {
  return withJobLock(input.previewId, async () => {
    const job = await readJob(input.previewId);
    if (!job) return { ok: false, enqueue: false, error: "Unknown preview." };
    const action = applyVerifiedPayment(job, { ...input, mode: "stripe" });
    job.updatedAt = new Date().toISOString();
    // Rebuilding the session indexes on replay also repairs partial store writes.
    await writeJob(job);
    return { ok: true, enqueue: action !== "stop", paidAt: job.paidAt, paymentIntentId: job.paymentIntentId };
  });
}
