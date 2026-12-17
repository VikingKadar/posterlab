import { deletionDeadline } from "@/lib/env";
import { AppError, safeErrorMessage } from "@/lib/errors";
import { createId } from "@/lib/ids";
import { readJob, purgeExpiredCustomerFiles, withJobLock, writeJob } from "@/lib/jobs";
import { toWatermarkedPreview } from "@/lib/images";
import { screenUpload } from "@/lib/moderation";
import { getImageProvider } from "@/lib/providers";
import { consumePreviewAttempt, getRateLimitStore, type RateLimitStore } from "@/lib/rate-limit";
import { getStyle } from "@/lib/styles";
import { readDataFile, writeDataFile } from "@/lib/storage";
import { verifyTurnstile } from "@/lib/turnstile";
import type { ImageMimeType, PreviewJob } from "@/lib/types";
import { extensionForMime, validateUpload } from "@/lib/uploads";

export type IncomingPhoto = {
  bytes: Buffer;
};

export async function startPreview(input: {
  sessionId: string;
  ip: string;
  styleId: string;
  turnstileToken?: string;
  files: IncomingPhoto[];
  store?: RateLimitStore;
  now?: Date;
}): Promise<{ id: string; status: "queued" }> {
  const style = getStyle(input.styleId);
  if (!style) throw new AppError("Choose one of the four styles.");
  if (input.files.length < 1) throw new AppError("Upload a photo to continue.");
  if (input.files.length > 2) throw new AppError("You can upload two photos at most.");
  if (input.files.length === 2 && !style.acceptsSecondPhoto) {
    throw new AppError("This style uses one photo.");
  }

  await verifyTurnstile({ token: input.turnstileToken, ip: input.ip });
  await screenUpload();

  const validated = input.files.map((file) => {
    const mimeType = validateUpload(file.bytes);
    return { mimeType, bytes: file.bytes };
  });

  const store = input.store ?? getRateLimitStore();
  await consumePreviewAttempt(store, { sessionId: input.sessionId, ip: input.ip });

  await purgeExpiredCustomerFiles(input.now ?? new Date());

  const now = input.now ?? new Date();
  const id = createId();
  const uploads = [];
  for (let index = 0; index < validated.length; index += 1) {
    const file = validated[index];
    if (!file) continue;
    const relativePath = `uploads/${id}-${index}.${extensionForMime(file.mimeType)}`;
    await writeDataFile(relativePath, file.bytes);
    uploads.push({
      relativePath,
      mimeType: file.mimeType,
      bytes: file.bytes.length,
    });
  }

  const job: PreviewJob = {
    id,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    deleteAfter: deletionDeadline(now).toISOString(),
    sessionId: input.sessionId,
    styleId: style.id,
    status: "queued",
    uploads,
    fulfillmentStatus: "idle",
  };
  await writeJob(job);
  return { id, status: "queued" };
}

export async function retryPreview(id: string): Promise<void> {
  const job = await readJob(id);
  if (!job) throw new AppError("Preview not found.", 404);
  if (job.status === "ready") return;
  const age = Date.now() - Date.parse(job.updatedAt);
  if (job.status === "processing" && age < 120_000) {
    throw new AppError("This preview is still being made.", 409);
  }
  job.status = "queued";
  job.error = undefined;
  job.updatedAt = new Date().toISOString();
  await writeJob(job);
}

export async function processPreview(id: string): Promise<void> {
  await withJobLock(id, async () => {
    const job = await readJob(id);
    if (!job) return;
    if (job.status === "ready") return;
    if (job.status === "processing") {
      const age = Date.now() - Date.parse(job.updatedAt);
      if (age < 120_000) return;
    }

    job.status = "processing";
    job.error = undefined;
    job.updatedAt = new Date().toISOString();
    await writeJob(job);

    try {
      const style = getStyle(job.styleId);
      if (!style) throw new AppError("That style is no longer available.");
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
        imageSize: "1K",
      });
      const previewBytes = await toWatermarkedPreview(generated.bytes);
      const relativePath = `previews/${job.id}.jpg`;
      await writeDataFile(relativePath, previewBytes);
      const fresh = await readJob(id);
      if (!fresh) return;
      fresh.status = "ready";
      fresh.error = undefined;
      fresh.provider = generated.provider;
      fresh.model = generated.model;
      fresh.preview = {
        relativePath,
        mimeType: "image/jpeg",
        bytes: previewBytes.length,
      };
      fresh.updatedAt = new Date().toISOString();
      await writeJob(fresh);
    } catch (error) {
      const fresh = await readJob(id);
      if (!fresh) return;
      fresh.status = "failed";
      fresh.error = safeErrorMessage(error);
      fresh.updatedAt = new Date().toISOString();
      await writeJob(fresh);
    }
  });
}
