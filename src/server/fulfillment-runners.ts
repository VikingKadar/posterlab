import { buildArteloCreateOrder, createArteloOrder, type ArteloOrderResult } from "@/lib/artelo";
import { expectedDeliveryWindow } from "@/lib/cutoff";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendOrderTracking } from "@/lib/fulfillment";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { isPrimaryPayment, readJob, withJobLock, writeJob } from "@/lib/jobs";
import { PRODUCT, quoteOrder, selectionEquals } from "@/lib/product";
import { hasPaymentHold } from "@/lib/payment-hold";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview, type UpscaleResult } from "@/lib/topaz";
import type { ArteloOrderRecord, PreviewJob } from "@/lib/types";
import { ArteloClient, buildArteloOrder, type PrintAddress } from "@/server/artelo-client";
import { assertLiveReady } from "@/server/env-guard";
import type { PaidOrder, StepName, StepRunner } from "@/server/fulfillment-steps";

export type FulfillmentRunnerDeps = {
  sendOrderTracking?: (job: PreviewJob) => Promise<void>;
  buildGiftPdf?: (input: { styleName: string; frame: "black" | "oak"; digitalOnly?: boolean; previewBytes: Buffer; orderNumber: string }) => Promise<Uint8Array>;
  upscale?: (approved: Buffer, options?: { resumeProcessId?: string; onSubmitted?: (processId: string) => Promise<void> }) => Promise<UpscaleResult>;
  createArtelo?: (body: ReturnType<typeof buildArteloCreateOrder>) => Promise<ArteloOrderResult>;
  readJob?: (id: string) => Promise<PreviewJob | null>;
  writeJob?: (job: PreviewJob) => Promise<void>;
  readDataFile?: (key: string) => Promise<Buffer>;
  writeDataFile?: (key: string, bytes: Buffer) => Promise<void>;
};

export function createFulfillmentRunners(deps: FulfillmentRunnerDeps = {}): Record<StepName, StepRunner> {
  const read = deps.readJob ?? readJob;
  const write = deps.writeJob ?? writeJob;
  const readFile = deps.readDataFile ?? readDataFile;
  const writeFile = deps.writeDataFile ?? writeDataFile;
  const giftPdf = deps.buildGiftPdf ?? ((input) => buildGiftRevealPdf({ styleName: input.styleName, frame: input.frame, digitalOnly: input.digitalOnly, previewBytes: input.previewBytes, variant: "sneak", orderNumber: input.orderNumber }));
  const upscale = deps.upscale ?? upscaleApprovedPreview;
  const mockArtelo = deps.createArtelo ?? createArteloOrder;

  async function active(order: PaidOrder) {
    const job = await read(order.previewId);
    if (!job) throw new Error("JOB_NOT_FOUND");
    // Returning normally checkpoints a step as done even if no print took place.
    if (job.paymentHold || await hasPaymentHold(order.checkoutSessionId)) throw new Error("PAYMENT_UNDER_REVIEW");
    if (order.cancelledAt || job.cancelledAt || job.fulfillmentStatus === "cancelled" ||
        !isPrimaryPayment(job, order.checkoutSessionId)) return null;
    if (job.refundRequestedAt) throw new Error("REFUND_RECONCILIATION_REQUIRED");
    const checkout = job.checkout!;
    const receipt = job.paidSessions?.find(p => p.sessionId === order.checkoutSessionId);
    const amounts = checkout.amounts;
    if ((receipt && (receipt.amountCents !== checkout.amountCents || !selectionEquals(receipt.selection, checkout.selection))) ||
        (amounts ? !receipt?.amounts || amounts.subtotalCents !== receipt.amounts.subtotalCents ||
          amounts.taxCents !== receipt.amounts.taxCents || amounts.shippingCents !== receipt.amounts.shippingCents ||
          amounts.physicalCents !== receipt.amounts.physicalCents ||
          amounts.subtotalCents + amounts.shippingCents + amounts.taxCents !== checkout.amountCents
          : checkout.amountCents !== quoteOrder(checkout.selection).amountCents)) {
      throw new Error("ORDER_PRICE_MISMATCH");
    }
    if (order.checkoutSessionId.startsWith("cs_live_")) {
      if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") || process.env.ALLOW_LIVE_STRIPE !== "true") {
        throw new Error("LIVE_ORDER_DISABLED");
      }
      assertLiveReady(process.env);
    }
    return job;
  }

  // Never hold the preview lock while polling Topaz. Merge just the finished step
  // into a fresh record so a parallel cancellation or second payment survives.
  async function commit(order: PaidOrder, patch: Pick<Partial<PreviewJob>,
    "orderTracking" | "orderEmail" | "expectedDelivery" | "giftReveal" | "print" | "printMeta" | "fulfillmentStatus">) {
    return withJobLock(order.previewId, async () => {
      const fresh = await active(order);
      if (!fresh) return;
      await write({ ...fresh, ...patch, updatedAt: new Date().toISOString() });
    });
  }

  return {
    purchase_event: async (order) => {
      const job = await active(order);
      if (!job) return;
      if (deps.sendOrderTracking) await deps.sendOrderTracking(job);
      else await sendOrderTracking(job, (tracked) => commit(order, { orderTracking: tracked.orderTracking }));
      const fresh = await active(order);
      if (!fresh) return;
      const emailResult = await sendOrderConfirmationEmail(fresh);
      await commit(order, {
        orderEmail: { ...emailResult, sentAt: emailResult.status === "sent" ? fresh.orderEmail?.sentAt ?? new Date().toISOString() : undefined },
        expectedDelivery: fresh.checkout!.selection.digitalOnly
          ? "Digital file available after payment is confirmed."
          : expectedDeliveryWindow(new Date(fresh.paidAt!)).text,
      });
    },
    gift_pdf: async (order) => {
      const job = await active(order);
      if (!job || job.giftReveal) return;
      const style = getStyle(job.styleId);
      const selection = job.checkout!.selection;
      const original = await readFile(job.originalPreview!.relativePath);
      const pdf = await giftPdf({ styleName: style?.name ?? "Portrait", frame: selection.frame,
        digitalOnly: selection.digitalOnly, previewBytes: original, orderNumber: posterlabOrderId(job.id) });
      const rel = `gifts/${job.id}.pdf`;
      await writeFile(rel, Buffer.from(pdf));
      await commit(order, { giftReveal: { relativePath: rel, mimeType: "application/pdf", bytes: pdf.byteLength } });
    },
    upscale: async (order, save) => {
      const job = await active(order);
      if (!job) return;
      const digitalOnly = job.checkout!.selection.digitalOnly;
      if (job.print) {
        if (digitalOnly) await commit(order, { fulfillmentStatus: "ordered" });
        return;
      }
      const original = await readFile(job.originalPreview!.relativePath);
      const result = await upscale(original, {
        resumeProcessId: order.topazProcessId,
        onSubmitted: async (processId) => save({ topazProcessId: processId }),
      });
      const rel = `prints/${job.id}.jpg`;
      await writeFile(rel, result.bytes);
      await commit(order, {
        print: { relativePath: rel, mimeType: "image/jpeg", bytes: result.bytes.length },
        printMeta: { width: PRODUCT.printWidth, height: PRODUCT.printHeight, dpi: PRODUCT.printDpi, upscaleProvider: result.provider, model: result.model, processId: result.processId },
        ...(digitalOnly ? { fulfillmentStatus: "ordered" } : {}),
      });
    },
    artelo: async (order) => {
      await withJobLock(order.previewId, async () => {
        const job = await active(order);
        if (!job || job.artelo) return;
        const style = getStyle(job.styleId);
        const selection = job.checkout!.selection;
        if (selection.digitalOnly) return;
        if (!job.print || !job.shipping) throw new Error("ORDER_NOT_PREPARED");
        const paidMs = Date.parse(job.paidAt!);
        if (!Number.isFinite(paidMs) || Date.now() < paidMs + 3_600_000) throw new Error("CANCELLATION_WINDOW_OPEN");
        const quote = quoteOrder(selection, style?.name);
        const amounts = job.checkout!.amounts;
        const artworkUrl = signedPrintUrl(job.id);
        const createdAt = job.paidAt ?? new Date().toISOString();

        let record: ArteloOrderRecord;
        if (process.env.ARTELO_API_KEY) {
          const address: PrintAddress = {
            name: job.shipping!.name,
            street1: job.shipping!.street1,
            street2: job.shipping!.street2,
            city: job.shipping!.city,
            state: job.shipping!.state,
            zipcode: job.shipping!.zipcode,
            country: "US",
            email: job.shipping!.email,
            phone: job.shipping!.phone,
          };
          const isTestOrder = !order.checkoutSessionId.startsWith("cs_live_") || process.env.ARTELO_ALLOW_LIVE_ORDERS !== "true";
          const body = buildArteloOrder({
            orderId: order.orderId,
            createdAt,
            frame: selection.frame === "oak" ? "oak" : "black",
            quantity: quote.frameCount as 1 | 2,
            totalUsd: amounts ? amounts.subtotalCents / 100 : quote.valueDollars,
            unitPriceUsd: amounts ? amounts.physicalCents / (100 * quote.frameCount) : quote.arteloUnitPriceDollars,
            artworkUrl,
            address,
            isTestOrder,
            paperType: "MattePoster",
          });
          const created = await new ArteloClient(process.env.ARTELO_API_KEY).createOnce(body);
          record = { mode: "api", id: created.id, status: created.status, isTestOrder, orderId: created.orderId ?? order.orderId };
        } else {
          const body = buildArteloCreateOrder({ orderId: order.orderId, createdAt, shipping: job.shipping!, artworkUrl, isTestOrder: true, selection, amounts, styleName: style?.name });
          record = await mockArtelo(body);
        }
        job.artelo = record;
        job.fulfillmentStatus = "ordered";
        await write(job);
      });
    },
  };
}
