import { buildArteloCreateOrder, createArteloOrder } from "@/lib/artelo";
import { applyVerifiedPayment } from "@/lib/payment-record";
import { publicOrigin } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";
import { expectedDeliveryWindow } from "@/lib/cutoff";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { assertMockCheckoutVersion } from "@/lib/mock-checkout";
import { parseOrderSelection, PRODUCT, quoteOrder, type OrderSelection } from "@/lib/product";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview } from "@/lib/topaz";
import { sendMetaCapi, sendPostHog, type TrackingProperties } from "@/lib/tracking";
import { UUID_PATTERN } from "@/lib/tracking-events";
import { resolveGrant } from "@/lib/privacy-store";
import { purchaseEventId } from "@/server/meta-capi";
import type { CheckoutRecord, PreviewJob, ShippingAddress } from "@/lib/types";

export type FulfillmentResult =
  | { ok: true; job: PreviewJob; duplicate: boolean }
  | { ok: false; retry: boolean; error: string };

function trackingStatus(value: "sent" | "failed" | "skipped"): { status: "sent" | "failed" | "skipped"; sentAt?: string } {
  return value === "sent" ? { status: value, sentAt: new Date().toISOString() } : { status: value };
}

export async function sendOrderTracking(job: PreviewJob, persist: (job: PreviewJob) => Promise<void> = writeJob): Promise<void> {
  if (job.checkout?.mode !== "stripe") return;
  const selection = job.checkout.selection;
  // Keep opaque historical UUIDs on retry. Do not copy checkout IDs or the preview access link.
  const previous = job.orderTracking?.purchaseEventId;
  const eventId = previous && UUID_PATTERN.test(previous) ? previous : purchaseEventId(job.checkout.sessionId);
  const origin = publicOrigin();
  const properties: TrackingProperties = {
    value: (job.checkout.amounts?.subtotalCents ?? job.checkout.amountCents) / 100, currency: "USD", order_id: eventId,
    ...(selection.digitalOnly ? { digital_only: true } : { frame: selection.frame, pack: selection.pack }),
    digital_bump: selection.digitalBump,
  };
  const event = {
    event: "order_completed" as const, eventId, properties,
    url: new URL("/success", origin).href,
    timestampMs: Date.parse(job.paidAt ?? ""),
  };
  // Only consent recorded for this exact checkout can authorize a measurement.
  // Never send the customer's contact information, a preview, session ID or IP.
  const eligible = process.env.OPTIONAL_MEASUREMENT_ENABLED === "true" &&
    job.checkout.sessionId.startsWith("cs_live_") && job.checkout.amountCents > 0 &&
    Number.isFinite(event.timestampMs) && !job.cancelledAt && !job.refundRequestedAt &&
    !job.needsReview && job.fulfillmentStatus !== "cancelled" &&
    ["royal", "gallery", "scandinavian"].includes(job.styleId);
  const ref = eligible ? job.checkout.privacyRef : undefined;
  let meta = job.orderTracking?.meta?.status ?? "skipped";
  let posthog = job.orderTracking?.posthog?.status ?? "skipped";
  if (meta !== "sent") {
    const id = (await resolveGrant(ref))?.ads;
    meta = id ? await sendMetaCapi({ ...event, distinctId: id, userData: { visitorId: id } }) : "skipped";
  }
  if (posthog !== "sent") {
    // Check again after awaiting Meta. A withdrawal also wins between two sends.
    const id = (await resolveGrant(ref))?.analytics;
    posthog = id ? await sendPostHog({ ...event, distinctId: id }) : "skipped";
  }

  job.orderTracking = {
    purchaseEventId: eventId,
    meta: job.orderTracking?.meta?.status === "sent" ? job.orderTracking.meta : trackingStatus(meta),
    posthog: job.orderTracking?.posthog?.status === "sent" ? job.orderTracking.posthog : trackingStatus(posthog),
  };
  await persist(job);
}

/**
 * Post-payment fulfilment, idempotent under retries:
 * 1) Gift Reveal PDF generated immediately from the approved preview.
 * 2) Topaz Image Upscale of that EXACT stored preview → 3675×4875 @ 300 DPI master.
 * 3) Artelo order (test mode unless explicitly live) with a signed short-lived print URL.
 * No image is regenerated after payment.
 */
export async function fulfillPaidPreview(input: {
  previewId: string;
  stripeSessionId: string;
  shipping: ShippingAddress;
  paidAt?: string;
  checkoutMode: "stripe" | "mock";
  /** Browser simulation only. Verified provider payments can belong to an older checkout. */
  mockCheckoutVersion?: string;
  paymentIntentId?: string;
  eventId?: string;
  tracking?: CheckoutRecord["tracking"];
  /** The verified paid selection from Stripe metadata (trusted, never the open tab). */
  selection?: OrderSelection;
  amountCents?: number;
  amounts?: CheckoutRecord["amounts"];
}): Promise<FulfillmentResult> {
  return withJobLock(input.previewId, async () => {
    const job = await readJob(input.previewId);
    if (!job) return { ok: false, retry: false, error: "Unknown preview." };
    if (job.paymentHold) return { ok: false, retry: false, error: "ORDER_HELD" };
    // A second tab may have replaced the draft while this request waited for the lock.
    if (input.checkoutMode === "mock" && input.mockCheckoutVersion !== undefined) {
      assertMockCheckoutVersion(job.checkout, input.mockCheckoutVersion, input.stripeSessionId);
    }
    if (job.status !== "ready" || !job.preview || !job.originalPreview) {
      return { ok: false, retry: false, error: "The approved preview is not available." };
    }

    const style = getStyle(job.styleId);
    if (!style) return { ok: false, retry: false, error: "That style is no longer available." };

    const selection = input.selection ?? parseOrderSelection(job.checkout?.selection ?? {});
    const nowIso = new Date().toISOString();
    const sessionPaidAt = input.paidAt ?? nowIso;
    const action = applyVerifiedPayment(job, {
      mode: input.checkoutMode, sessionId: input.stripeSessionId, selection, shipping: input.shipping,
      amountCents: input.amountCents ?? quoteOrder(selection, style.name).amountCents, amounts: input.amounts, paidAt: sessionPaidAt,
      paymentIntentId: input.paymentIntentId, eventId: input.eventId, tracking: input.tracking,
    });
    job.updatedAt = nowIso;
    if (action === "conflict") return { ok: false, retry: false, error: "RECEIPT_CONFLICT" };
    if (action === "stop") {
      await writeJob(job);
      return { ok: true, job, duplicate: true };
    }
    const paidSelection = job.checkout!.selection;
    if (job.artelo || (paidSelection.digitalOnly && job.fulfillmentStatus === "ordered")) {
      await sendOrderTracking(job);
      return { ok: true, job, duplicate: true };
    }

    job.fulfillmentStatus = "generating";
    job.fulfillmentError = undefined;
    job.updatedAt = nowIso;
    await writeJob(job);

    job.expectedDelivery = paidSelection.digitalOnly
      ? "Digital file available after payment is confirmed."
      : expectedDeliveryWindow(new Date(job.paidAt ?? sessionPaidAt)).text;
    await writeJob(job);

    // The sale is a fact even if Topaz or Artelo is down. Fire Meta Purchase + PostHog
    // immediately and independently of the print pipeline, before any upscale/order work.
    await sendOrderTracking(job);
    try {
      const emailResult = await sendOrderConfirmationEmail(job);
      job.orderEmail = { ...emailResult, sentAt: emailResult.status === "sent" ? new Date().toISOString() : undefined };
      await writeJob(job);
    } catch (error) {
      console.error("[email] order confirmation failed", error instanceof Error ? error.message : "unknown");
    }

    try {
      const originalBytes = await readDataFile(job.originalPreview.relativePath);
      const orderId = posterlabOrderId(job.id);

      // 1) Free printable Gift Reveal — available on the confirmation page immediately.
      if (!job.giftReveal) {
        const pdf = await buildGiftRevealPdf({
          styleName: style.name,
          frame: paidSelection.frame,
          digitalOnly: paidSelection.digitalOnly,
          previewBytes: originalBytes,
          variant: "sneak",
          deliveryWindowDates: process.env.GIFT_REVEAL_DELIVERY_WINDOW_DATES || undefined,
          orderNumber: orderId,
        });
        const relativePath = `gifts/${job.id}.pdf`;
        await writeDataFile(relativePath, Buffer.from(pdf));
        job.giftReveal = { relativePath, mimeType: "application/pdf", bytes: pdf.byteLength };
        job.updatedAt = new Date().toISOString();
        await writeJob(job);
      }

      // 2) Post-purchase upscale of the exact approved preview — never regenerate the portrait.
      if (!job.print) {
        const upscaled = await upscaleApprovedPreview(originalBytes);
        const relativePath = `prints/${job.id}.jpg`;
        await writeDataFile(relativePath, upscaled.bytes);
        job.print = { relativePath, mimeType: "image/jpeg", bytes: upscaled.bytes.length };
        job.printMeta = {
          width: PRODUCT.printWidth,
          height: PRODUCT.printHeight,
          dpi: PRODUCT.printDpi,
          upscaleProvider: upscaled.provider,
          model: upscaled.model,
          processId: upscaled.processId,
        };
        job.updatedAt = new Date().toISOString();
        await writeJob(job);
      }

      if (paidSelection.digitalOnly) {
        job.fulfillmentStatus = "ordered";
        job.fulfillmentError = undefined;
        job.updatedAt = new Date().toISOString();
        await writeJob(job);
        return { ok: true, job, duplicate: false };
      }

      // 3) Print partner order. Mock unless a key is configured; live only with explicit flag.
      const artworkUrl = signedPrintUrl(job.id);
      const body = buildArteloCreateOrder({
        orderId,
        createdAt: job.paidAt ?? sessionPaidAt,
        shipping: job.shipping!,
        artworkUrl,
        isTestOrder: true,
        selection: paidSelection,
        amounts: job.checkout!.amounts,
        styleName: style.name,
      });
      const artelo = await createArteloOrder(body);
      job.artelo = artelo;
      job.fulfillmentStatus = "ordered";
      job.fulfillmentError = undefined;
      job.paidAt = job.paidAt ?? sessionPaidAt;
      job.updatedAt = new Date().toISOString();
      await writeJob(job);

      return { ok: true, job, duplicate: false };
    } catch (error) {
      const message = safeErrorMessage(error);
      job.fulfillmentStatus = "failed";
      job.fulfillmentError = message;
      job.updatedAt = new Date().toISOString();
      await writeJob(job);
      // The customer has paid: let Stripe retry this webhook while the job is recoverable.
      return { ok: false, retry: true, error: message };
    }
  });
}
