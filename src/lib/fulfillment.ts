import { buildArteloCreateOrder, createArteloOrder } from "@/lib/artelo";
import { publicOrigin } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";
import { expectedDeliveryWindow } from "@/lib/cutoff";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { parseOrderSelection, PRODUCT, quoteOrder, type OrderSelection } from "@/lib/product";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview } from "@/lib/topaz";
import { newEventId, sendMetaCapi, sendPostHog, type TrackingProperties } from "@/lib/tracking";
import type { PreviewJob, ShippingAddress } from "@/lib/types";

export type FulfillmentResult =
  | { ok: true; job: PreviewJob; duplicate: boolean }
  | { ok: false; retry: boolean; error: string };

function trackingStatus(value: "sent" | "failed" | "skipped"): { status: "sent" | "failed" | "skipped"; sentAt?: string } {
  return value === "sent" ? { status: value, sentAt: new Date().toISOString() } : { status: value };
}

export async function sendOrderTracking(job: PreviewJob): Promise<void> {
  if (job.checkout?.mode !== "stripe") return;
  const selection = job.checkout.selection;
  const style = getStyle(job.styleId);
  const quote = quoteOrder(selection, style?.name);
  const eventId = job.orderTracking?.purchaseEventId ?? job.checkout?.eventId ?? newEventId();
  const origin = publicOrigin();
  const visitor = job.visitorId || job.sessionId;
  const tracking = job.checkout.tracking ?? {};

  const properties: TrackingProperties = {
    value: quote.valueDollars,
    currency: "USD",
    order_id: posterlabOrderId(job.id),
    style: job.styleId,
    frame: selection.frame,
    pack: selection.pack,
    digital_bump: selection.digitalBump,
  };
  const url = `${origin}/success?session_id=${encodeURIComponent(job.checkout.sessionId)}`;
  const userData = {
    email: job.shipping?.email,
    visitorId: visitor,
    ip: tracking.ip,
    userAgent: tracking.userAgent,
    fbp: tracking.fbp,
    fbc: tracking.fbc,
  };

  // Only re-send what is not yet confirmed sent, so a Meta retry never duplicates PostHog and vice versa.
  const metaNeedsSend = job.orderTracking?.meta?.status !== "sent";
  const posthogNeedsSend = job.orderTracking?.posthog?.status !== "sent";

  // Exclude Stripe test orders and $0 orders from live Meta CAPI unless a Test Events code is set.
  const isTestOrder = job.checkout.sessionId.startsWith("cs_test_");
  const isZeroOrder = (job.checkout.amountCents ?? quote.amountCents) <= 0;
  const skipMeta = (isTestOrder || isZeroOrder) && !process.env.META_CAPI_TEST_EVENT_CODE;

  let meta = job.orderTracking?.meta?.status ?? "skipped";
  let posthog = job.orderTracking?.posthog?.status ?? "skipped";

  if (metaNeedsSend && !skipMeta) {
    meta = await sendMetaCapi({ event: "order_completed", eventId, distinctId: visitor, properties, url, userData });
  } else if (skipMeta) {
    meta = "skipped";
  }
  if (posthogNeedsSend) {
    posthog = await sendPostHog({ event: "order_completed", eventId, distinctId: visitor, properties, url, userData });
  }

  job.orderTracking = {
    purchaseEventId: eventId,
    meta: trackingStatus(meta),
    posthog: trackingStatus(posthog),
  };
  await writeJob(job);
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
  /** The verified paid selection from Stripe metadata (trusted, never the open tab). */
  selection?: OrderSelection;
  amountCents?: number;
}): Promise<FulfillmentResult> {
  return withJobLock(input.previewId, async () => {
    const job = await readJob(input.previewId);
    if (!job) return { ok: false, retry: false, error: "Unknown preview." };
    if (job.status !== "ready" || !job.preview || !job.originalPreview) {
      return { ok: false, retry: false, error: "The approved preview is not available." };
    }

    const style = getStyle(job.styleId);
    if (!style) return { ok: false, retry: false, error: "That style is no longer available." };

    const paidSelection = input.selection ?? parseOrderSelection(job.checkout?.selection ?? {});
    const paidAmountCents = input.amountCents ?? quoteOrder(paidSelection, style.name).amountCents;
    const nowIso = new Date().toISOString();
    const sessionPaidAt = input.paidAt ?? nowIso;
    const paidSessions = job.paidSessions ?? [];
    const thisPaid = paidSessions.find((paid) => paid.sessionId === input.stripeSessionId);

    // Case A: a second, DIFFERENT session was paid for an already-paid preview. Never drop it
    // silently and never auto-print twice — store it and flag it for a human to refund or fulfil.
    if (job.paidAt && !thisPaid) {
      job.paidSessions = [
        ...paidSessions,
        { sessionId: input.stripeSessionId, selection: paidSelection, amountCents: paidAmountCents, paidAt: sessionPaidAt, needsReview: true },
      ];
      job.needsReview = true;
      job.updatedAt = nowIso;
      console.error(
        `[fulfill] second paid session ${input.stripeSessionId} for already-paid preview ${input.previewId}; needs review (not auto-printed).`,
      );
      await writeJob(job);
      return { ok: true, job, duplicate: true };
    }

    // Case B: already fully ordered (duplicate webhook of the same session). Do not corrupt
    // fulfillmentStatus; just make sure tracking is complete and status is ordered.
    if (job.artelo) {
      await sendOrderTracking(job);
      if (job.fulfillmentStatus !== "ordered") {
        job.fulfillmentStatus = "ordered";
        job.updatedAt = nowIso;
        await writeJob(job);
      }
      return { ok: true, job, duplicate: true };
    }

    // Case C: first payment, or resuming an incomplete paid fulfilment.
    const isFirstPayment = !job.paidAt;
    if (isFirstPayment) {
      job.paidAt = sessionPaidAt;
      job.shipping = input.shipping;
      job.paidSessions = [{ sessionId: input.stripeSessionId, selection: paidSelection, amountCents: paidAmountCents, paidAt: sessionPaidAt }];
      job.checkout = {
        mode: input.checkoutMode,
        sessionId: input.stripeSessionId,
        url: job.checkout?.url ?? "",
        eventId: job.checkout?.eventId ?? "",
        selection: paidSelection,
        amountCents: paidAmountCents,
        tracking: job.checkout?.tracking,
      };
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
      job.orderEmail = { ...emailResult, sentAt: new Date().toISOString() };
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
        shipping: input.shipping,
        artworkUrl,
        isTestOrder: true,
        selection: paidSelection,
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
