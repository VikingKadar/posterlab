import {
  artworkUrlForPreview,
  buildArteloCreateOrder,
  createArteloOrder,
} from "@/lib/artelo";
import { AppError, safeErrorMessage } from "@/lib/errors";
import { posterlabOrderId } from "@/lib/ids";
import { toPrintFile } from "@/lib/images";
import { readJob, withJobLock, writeJob } from "@/lib/jobs";
import { getImageProvider } from "@/lib/providers";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { getStyle } from "@/lib/styles";
import type { ImageMimeType, PreviewJob, ShippingAddress } from "@/lib/types";

export type FulfillmentResult =
  | { ok: true; job: PreviewJob; duplicate: boolean }
  | { ok: false; retry: boolean; error: string };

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
    if (job.status !== "ready" || !job.preview) {
      return { ok: false, retry: false, error: "The preview is not ready to order." };
    }
    if (job.artelo) return { ok: true, job, duplicate: true };

    const paidAt = input.paidAt ?? new Date().toISOString();
    job.paidAt = job.paidAt ?? paidAt;
    job.shipping = input.shipping;
    job.checkout = {
      mode: input.checkoutMode,
      sessionId: input.stripeSessionId,
      url: job.checkout?.url ?? "",
    };
    job.fulfillmentStatus = "generating";
    job.fulfillmentError = undefined;
    job.updatedAt = new Date().toISOString();
    await writeJob(job);

    try {
      const style = getStyle(job.styleId);
      if (!style) throw new AppError("That style is no longer available.");
      let relativePath = job.print?.relativePath;
      let providerName = job.provider;
      let model = job.model;
      if (!relativePath) {
        const images = [];
        for (const file of job.uploads) {
          images.push({
            mimeType: file.mimeType as ImageMimeType,
            bytes: await readDataFile(file.relativePath),
          });
        }
        const provider = getImageProvider();
        const generated = await provider.generate({
          label: style.name,
          prompt: style.prompt,
          images,
          imageSize: "4K",
        });
        const printBytes = await toPrintFile(generated.bytes);
        relativePath = `prints/${job.id}.jpg`;
        await writeDataFile(relativePath, printBytes);
        providerName = generated.provider;
        model = generated.model;
        job.print = { relativePath, mimeType: "image/jpeg", bytes: printBytes.length };
        job.provider = providerName;
        job.model = model;
        job.updatedAt = new Date().toISOString();
        await writeJob(job);
      }

      const orderId = posterlabOrderId(job.id);
      const arteloBody = buildArteloCreateOrder({
        orderId,
        createdAt: paidAt,
        shipping: input.shipping,
        artworkUrl: artworkUrlForPreview(job.id),
        isTestOrder: true,
      });
      const artelo = await createArteloOrder(arteloBody);

      const fresh = await readJob(job.id);
      if (!fresh) return { ok: false, retry: true, error: "The order record disappeared." };
      fresh.provider = providerName;
      fresh.model = model;
      fresh.artelo = artelo;
      fresh.fulfillmentStatus = "ordered";
      fresh.fulfillmentError = undefined;
      fresh.paidAt = fresh.paidAt ?? paidAt;
      fresh.updatedAt = new Date().toISOString();
      await writeJob(fresh);
      return { ok: true, job: fresh, duplicate: false };
    } catch (error) {
      const fresh = await readJob(job.id);
      if (fresh) {
        fresh.fulfillmentStatus = "failed";
        fresh.fulfillmentError = safeErrorMessage(error);
        fresh.updatedAt = new Date().toISOString();
        await writeJob(fresh);
      }
      const retry = !(error instanceof AppError) || error.status >= 500;
      return { ok: false, retry, error: safeErrorMessage(error) };
    }
  });
}
