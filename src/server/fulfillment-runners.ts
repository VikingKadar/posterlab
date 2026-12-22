import { buildArteloCreateOrder, createArteloOrder, type ArteloCreateOrderRequest, type ArteloOrderResult } from "@/lib/artelo";
import { sendOrderTracking } from "@/lib/fulfillment";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { posterlabOrderId } from "@/lib/ids";
import { readJob, writeJob } from "@/lib/jobs";
import { PRODUCT } from "@/lib/product";
import { signedPrintUrl } from "@/lib/signed-url";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import { upscaleApprovedPreview, type UpscaleResult } from "@/lib/topaz";
import type { PreviewJob } from "@/lib/types";
import type { StepName, StepRunner } from "@/server/fulfillment-steps";

export type FulfillmentRunnerDeps = {
  sendOrderTracking?: (job: PreviewJob) => Promise<void>;
  buildGiftPdf?: (input: { styleName: string; frame: "black" | "oak"; previewBytes: Buffer; orderNumber: string }) => Promise<Uint8Array>;
  upscale?: (approved: Buffer) => Promise<UpscaleResult>;
  createArtelo?: (body: ArteloCreateOrderRequest) => Promise<ArteloOrderResult>;
  readJob?: (id: string) => Promise<PreviewJob | null>;
  writeJob?: (job: PreviewJob) => Promise<void>;
  readDataFile?: (key: string) => Promise<Buffer>;
  writeDataFile?: (key: string, bytes: Buffer) => Promise<void>;
};

/**
 * The four resumable QStash fulfilment steps. Each loads the approved preview job and
 * checkpoints its own result, so a retry never repeats a finished step or pays Topaz twice.
 * The `artelo` step is only run when phase === "artelo" (after the 1-hour cancel window).
 */
export function createFulfillmentRunners(deps: FulfillmentRunnerDeps = {}): Record<StepName, StepRunner> {
  const read = deps.readJob ?? readJob;
  const write = deps.writeJob ?? writeJob;
  const readFile = deps.readDataFile ?? readDataFile;
  const writeFile = deps.writeDataFile ?? writeDataFile;
  const track = deps.sendOrderTracking ?? sendOrderTracking;
  const giftPdf = deps.buildGiftPdf ?? ((input) => buildGiftRevealPdf({ styleName: input.styleName, frame: input.frame, previewBytes: input.previewBytes, variant: "sneak", orderNumber: input.orderNumber }));
  const upscale = deps.upscale ?? upscaleApprovedPreview;
  const artelo = deps.createArtelo ?? createArteloOrder;

  return {
    purchase_event: async (order) => {
      const job = await read(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      await track(job);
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
      const result = await upscale(original);
      // Persist topazProcessId BEFORE any later polling so a retry never pays twice.
      await save({ topazProcessId: result.processId });
      const rel = `prints/${job.id}.jpg`;
      await writeFile(rel, result.bytes);
      job.print = { relativePath: rel, mimeType: "image/jpeg", bytes: result.bytes.length };
      job.printMeta = { width: PRODUCT.printWidth, height: PRODUCT.printHeight, dpi: PRODUCT.printDpi, upscaleProvider: result.provider, model: result.model, processId: result.processId };
      await write(job);
    },
    artelo: async (order) => {
      const job = await read(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      if (job.artelo) return;
      const style = getStyle(job.styleId);
      const selection = job.checkout?.selection ?? { frame: "black", pack: "single", digitalBump: false };
      const body = buildArteloCreateOrder({
        orderId: order.orderId,
        createdAt: job.paidAt ?? new Date().toISOString(),
        shipping: job.shipping!,
        artworkUrl: signedPrintUrl(job.id),
        isTestOrder: true,
        selection,
        styleName: style?.name,
      });
      const result = await artelo(body);
      job.artelo = result;
      job.fulfillmentStatus = "ordered";
      await write(job);
    },
  };
}
