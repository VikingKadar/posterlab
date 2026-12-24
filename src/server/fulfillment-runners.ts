import { buildArteloCreateOrder, createArteloOrder, type ArteloOrderResult } from "@/lib/artelo";
import { expectedDeliveryWindow } from "@/lib/cutoff";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendOrderTracking } from "@/lib/fulfillment";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { PRODUCT, quoteOrder } from "@/lib/product";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview, type UpscaleResult } from "@/lib/topaz";
import type { ArteloOrderRecord, PreviewJob } from "@/lib/types";
import { ArteloClient, buildArteloOrder, type PrintAddress } from "@/server/artelo-client";
import type { StepName, StepRunner } from "@/server/fulfillment-steps";

export type FulfillmentRunnerDeps = {
  sendOrderTracking?: (job: PreviewJob) => Promise<void>;
  buildGiftPdf?: (input: { styleName: string; frame: "black" | "oak"; previewBytes: Buffer; orderNumber: string }) => Promise<Uint8Array>;
  upscale?: (approved: Buffer, options?: { onSubmitted?: (processId: string) => Promise<void> }) => Promise<UpscaleResult>;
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
  const track = deps.sendOrderTracking ?? sendOrderTracking;
  const giftPdf = deps.buildGiftPdf ?? ((input) => buildGiftRevealPdf({ styleName: input.styleName, frame: input.frame, previewBytes: input.previewBytes, variant: "sneak", orderNumber: input.orderNumber }));
  const upscale = deps.upscale ?? upscaleApprovedPreview;
  const mockArtelo = deps.createArtelo ?? createArteloOrder;

  return {
    purchase_event: async (order) => {
      const job = await read(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      await track(job);
      const emailResult = await sendOrderConfirmationEmail(job);
      job.orderEmail = { ...emailResult, sentAt: new Date().toISOString() };
      job.expectedDelivery = job.checkout?.selection.digitalOnly
        ? "Digital file available after payment is confirmed."
        : expectedDeliveryWindow(job.paidAt ? new Date(job.paidAt) : new Date()).text;
      await write(job);
    },
    gift_pdf: async (order) => {
      const job = await read(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      if (job.giftReveal) return;
      const style = getStyle(job.styleId);
      const selection = job.checkout?.selection ?? { frame: "black", pack: "single", digitalBump: false };
      const original = await readFile(job.originalPreview!.relativePath);
      const pdf = await giftPdf({ styleName: style?.name ?? "Portrait", frame: selection.frame, previewBytes: original, orderNumber: posterlabOrderId(job.id) });
      const rel = `gifts/${job.id}.pdf`;
      await writeFile(rel, Buffer.from(pdf));
      job.giftReveal = { relativePath: rel, mimeType: "application/pdf", bytes: pdf.byteLength };
      await write(job);
    },
    upscale: async (order, save) => {
      const job = await read(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      if (job.print) return;
      const original = await readFile(job.originalPreview!.relativePath);
      // Persist topazProcessId BEFORE polling so a retry never pays for a second Topaz job.
      const result = await upscale(original, { onSubmitted: async (processId) => save({ topazProcessId: processId }) });
      const rel = `prints/${job.id}.jpg`;
      await writeFile(rel, result.bytes);
      job.print = { relativePath: rel, mimeType: "image/jpeg", bytes: result.bytes.length };
      job.printMeta = { width: PRODUCT.printWidth, height: PRODUCT.printHeight, dpi: PRODUCT.printDpi, upscaleProvider: result.provider, model: result.model, processId: result.processId };
      await write(job);
    },
    artelo: async (order) => {
      await withJobLock(order.previewId, async () => {
        const job = await read(order.previewId);
        if (!job) throw new Error("JOB_NOT_FOUND");
        // Never print a cancelled (or already submitted) order, even if the Redis
        // cancelledAt flag was not written because cancelPaidOrder hit LOCK_BUSY.
        if (job.artelo || job.cancelledAt || job.fulfillmentStatus === "cancelled") return;
        const style = getStyle(job.styleId);
        const selection = job.checkout?.selection ?? { frame: "black", pack: "single", digitalBump: false };
        if (selection.digitalOnly) {
          job.fulfillmentStatus = "ordered";
          await write(job);
          return;
        }
        const quote = quoteOrder(selection, style?.name);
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
          const isTestOrder = process.env.ARTELO_ALLOW_LIVE_ORDERS !== "true";
          const body = buildArteloOrder({
            orderId: order.orderId,
            createdAt,
            frame: selection.frame === "oak" ? "oak" : "black",
            quantity: quote.frameCount as 1 | 2,
            totalUsd: quote.valueDollars,
            unitPriceUsd: quote.arteloUnitPriceDollars,
            artworkUrl,
            address,
            isTestOrder,
            paperType: "MattePoster",
          });
          const created = await new ArteloClient(process.env.ARTELO_API_KEY).createOnce(body);
          record = { mode: "api", id: created.id, status: created.status, isTestOrder, orderId: created.orderId ?? order.orderId };
        } else {
          const body = buildArteloCreateOrder({ orderId: order.orderId, createdAt, shipping: job.shipping!, artworkUrl, isTestOrder: true, selection, styleName: style?.name });
          record = await mockArtelo(body);
        }
        job.artelo = record;
        job.fulfillmentStatus = "ordered";
        await write(job);
      });
    },
  };
}
