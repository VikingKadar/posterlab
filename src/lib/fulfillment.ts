import { buildArteloCreateOrder, createArteloOrder } from "@/lib/artelo";
import { publicOrigin } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { parseOrderSelection, PRODUCT, quoteOrder } from "@/lib/product";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview } from "@/lib/topaz";
import { dispatchTrackingEvent, newEventId } from "@/lib/tracking";
import type { PreviewJob, ShippingAddress } from "@/lib/types";

export type FulfillmentResult =
  | { ok: true; job: PreviewJob; duplicate: boolean }
  | { ok: false; retry: boolean; error: string };

async function maybeSendOrderCompleted(job: PreviewJob): Promise<void> {
  if (job.checkout?.mode !== "stripe") return;
  if (job.orderTracking?.meta?.status === "sent" && job.orderTracking?.posthog?.status === "sent") return;
  const selection = job.checkout.selection;
  const style = getStyle(job.styleId);
  const quote = quoteOrder(selection, style?.name);
  const eventId = job.orderTracking?.purchaseEventId ?? newEventId();
  const origin = publicOrigin();
  const visitor = job.visitorId || job.sessionId;
  const tracking = job.checkout.tracking ?? {};
  const result = await dispatchTrackingEvent({
    event: "order_completed",
    eventId,
    distinctId: visitor,
    properties: {
      value: quote.valueDollars,
      currency: "USD",
      order_id: posterlabOrderId(job.id),
      style: job.styleId,
      frame: selection.frame,
      pack: selection.pack,
      digital_bump: selection.digitalBump,
    },
    url: `${origin}/success?session_id=${encodeURIComponent(job.checkout.sessionId)}`,
    userData: {
      email: job.shipping?.email,
      visitorId: visitor,
      ip: tracking.ip,
      userAgent: tracking.userAgent,
      fbp: tracking.fbp,
      fbc: tracking.fbc,
    },
  });
  const status = (value: "sent" | "failed" | "skipped"): { status: "sent" | "failed" | "skipped"; sentAt?: string } =>
    value === "sent" ? { status: value, sentAt: new Date().toISOString() } : { status: value };
  // Per-platform status: a failed Meta send never records "sent", and the retry is per platform.
  job.orderTracking = {
    purchaseEventId: eventId,
    meta: status(result.meta),
    posthog: status(result.posthog),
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
}): Promise<FulfillmentResult> {
  return withJobLock(input.previewId, async () => {
    const job = await readJob(input.previewId);
    if (!job) return { ok: false, retry: false, error: "Unknown preview." };
    if (job.status !== "ready" || !job.preview || !job.originalPreview) {
      return { ok: false, retry: false, error: "The approved preview is not available." };
    }

    const selection = parseOrderSelection(job.checkout?.selection ?? {});
    const style = getStyle(job.styleId);
    if (!style) return { ok: false, retry: false, error: "That style is no longer available." };
    const quote = quoteOrder(selection, style.name);
    const nowIso = new Date().toISOString();
    const paidAt = job.paidAt ?? input.paidAt ?? nowIso;
    job.paidAt = paidAt;
    job.shipping = input.shipping;
    if (!job.checkout) {
      job.checkout = {
        mode: input.checkoutMode,
        sessionId: input.stripeSessionId,
        url: "",
        eventId: "",
        selection,
        amountCents: quote.amountCents,
      };
    }
    job.fulfillmentStatus = "generating";
    job.fulfillmentError = undefined;
    job.updatedAt = nowIso;
    await writeJob(job);

    // The sale is a fact even if Topaz or Artelo is down. Fire Meta Purchase + PostHog
    // immediately and independently of the print pipeline, before any upscale/order work.
    await maybeSendOrderCompleted(job);

    if (job.artelo) {
      return { ok: true, job, duplicate: true };
    }

    try {
      const originalBytes = await readDataFile(job.originalPreview.relativePath);
      const orderId = posterlabOrderId(job.id);

      // 1) Free printable Gift Reveal — available on the confirmation page immediately.
      if (!job.giftReveal) {
        const pdf = await buildGiftRevealPdf({
          styleName: style.name,
          frame: selection.frame,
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

      // 3) Print partner order. Mock unless a key is configured; live only with explicit flag.
      const artworkUrl = signedPrintUrl(job.id);
      const body = buildArteloCreateOrder({
        orderId,
        createdAt: paidAt,
        shipping: input.shipping,
        artworkUrl,
        isTestOrder: true,
        selection,
        styleName: style.name,
      });
      const artelo = await createArteloOrder(body);
      job.artelo = artelo;
      job.fulfillmentStatus = "ordered";
      job.fulfillmentError = undefined;
      job.paidAt = job.paidAt ?? paidAt;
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
