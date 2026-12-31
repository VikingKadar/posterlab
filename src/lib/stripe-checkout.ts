import Stripe from "stripe";
import { applyVerifiedPayment } from "@/lib/payment-record";
import { AppError } from "@/lib/errors";
import { createId } from "@/lib/ids";
import { fulfillPaidPreview, type FulfillmentResult } from "@/lib/fulfillment";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { parseOrderSelection, quoteOrder, selectionEquals, type OrderSelection } from "@/lib/product";
import { assessPaidCheckout } from "@/lib/paid-checkout";
import { hasPaymentHold, holdPayment } from "@/lib/payment-hold";
import { getStyle } from "@/lib/styles";
import { newEventId } from "@/lib/tracking";
import type { OrderAmounts, ShippingAddress } from "@/lib/types";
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
  if (initial.paymentHold || (initial.checkout?.mode === "stripe" && await hasPaymentHold(initial.checkout.sessionId))) {
    throw new AppError("Payment under review. Please do not pay again.", 409);
  }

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
    if (fresh.paidAt || fresh.paymentHold) {
      // Another tab completed payment while we were creating this session: revoke it.
      if (mode === "stripe") {
        try {
          await new Stripe(secret!).checkout.sessions.expire(sessionId);
        } catch {
          // already paid or expired — the webhook owns this order now
        }
      }
      throw new AppError(fresh.paymentHold ? "Payment under review. Please do not pay again." : "This preview is already paid.", 409);
    }

    if (fresh.checkout?.mode === "stripe") {
      const old = fresh.checkout;
      if (await hasPaymentHold(old.sessionId)) throw new AppError("Payment under review. Please do not pay again.", 409);
      fresh.previousQuotes = [...(fresh.previousQuotes ?? []), {
        sessionId: old.sessionId, selection: old.selection, amountCents: old.amountCents, amounts: old.amounts,
      }].slice(-20);
    }
    fresh.checkout = {
      mode,
      sessionId,
      url: sessionUrl,
      eventId,
      selection,
      amountCents: quote.amountCents,
      amounts: {
        subtotalCents: quote.amountCents,
        physicalCents: Math.round(quote.arteloUnitPriceDollars * 100 * quote.frameCount),
        taxCents: 0, shippingCents: 0,
      },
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

  const checked = await assessPaidCheckout(session);
  if (!checked.ok) return checked;
  const result = await fulfillPaidPreview({
    ...checked,
    stripeSessionId: session.id,
    checkoutMode: "stripe",
    paidAt: new Date().toISOString(),
  });
  if (!result.ok && result.error === "RECEIPT_CONFLICT") {
    await holdPayment(session, "RECEIPT_CONFLICT");
    return { ok: false, retry: false, error: "PAYMENT_UNDER_REVIEW" };
  }
  return result;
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
  amounts?: OrderAmounts;
  paidAt: string;
  paymentIntentId?: string | null;
  eventId?: string;
  tracking?: CheckoutTrackingContext;
}): Promise<{ ok: boolean; enqueue: boolean; error?: string; paidAt?: string; paymentIntentId?: string | null }> {
  return withJobLock(input.previewId, async () => {
    const job = await readJob(input.previewId);
    if (!job) return { ok: false, enqueue: false, error: "Unknown preview." };
    if (job.paymentHold) return { ok: false, enqueue: false, error: "PAYMENT_UNDER_REVIEW" };
    const action = applyVerifiedPayment(job, { ...input, mode: "stripe" });
    if (action === "conflict") {
      // Stop an in-flight worker before releasing the lock. The route records
      // the discrepant charge separately after the lock is released.
      if (!job.paidAt || job.checkout?.sessionId === input.sessionId) {
        await writeJob({ ...job, paymentHold: true, needsReview: true, updatedAt: new Date().toISOString() });
      }
      return { ok: false, enqueue: false, error: "RECEIPT_CONFLICT" };
    }
    job.updatedAt = new Date().toISOString();
    // Rebuilding the session indexes on replay also repairs partial store writes.
    await writeJob(job);
    return { ok: true, enqueue: action !== "stop", paidAt: job.paidAt, paymentIntentId: job.paymentIntentId };
  });
}
