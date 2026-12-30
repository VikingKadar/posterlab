import { aiDailyBudgetUsd, aiPreviewCostUsd, unpurchasedDeleteAfter } from "@/lib/env";
import { AppError, safeErrorMessage } from "@/lib/errors";
import { flowsEnabled } from "@/lib/flows-mode";
import { createId } from "@/lib/ids";
import { convertHeicToJpeg } from "@/lib/heic";
import { readJob, purgeExpiredCustomerFiles, withJobLock, writeJob } from "@/lib/jobs";
import { toWatermarkedPreview } from "@/lib/images";
import { screenUpload } from "@/lib/moderation";
import { getImageProvider } from "@/lib/providers";
import { addDedication, LOCAL_STUDY, localStudy, memorialCaption } from "@/lib/providers/local-study";
import {
  consumePreviewAttempt,
  getRateLimitStore,
  refundPreviewAttempt,
  releaseAiBudget,
  reserveAiBudget,
  type RateLimitStore,
} from "@/lib/rate-limit";
import { getStyle } from "@/lib/styles";
import { deleteDataFile, readDataFile, writeDataFile } from "@/lib/storage";
import { getRedis } from "@/lib/redis";
import { verifyTurnstile } from "@/lib/turnstile";
import { normalizePhoto } from "@/server/photo";
import { refundPreview, reservePreview } from "@/server/preview-quota";
import type { ImageMimeType, PreviewJob } from "@/lib/types";
import { extensionForMime, validateUpload } from "@/lib/uploads";

export type IncomingPhoto = {
  bytes: Buffer;
};

export type StartedPreview = {
  id: string;
  status: "queued";
  previewNum: number;
  upload: {
    mimeType: ImageMimeType;
    bytes: number;
    sizeKb: number;
    convertedHeic: boolean;
  };
};

function originalExtension(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

export async function startPreview(input: {
  sessionId: string;
  ip: string;
  styleId: string;
  memorialName?: string;
  memorialYears?: string;
  turnstileToken?: string;
  files: IncomingPhoto[];
  store?: RateLimitStore;
  now?: Date;
}): Promise<StartedPreview> {
  const style = getStyle(input.styleId);
  if (!style) throw new AppError("Choose an available portrait style.");
  const study = flowsEnabled();
  // The three legacy IDs are also used by the local storefront. Never fall back to
  // sending those uploads to external services if the test setup is unsafe.
  if (process.env.POSTERLAB_FLOWS === "1" && !study) {
    throw new AppError("Local previews are disabled in this environment.", 503);
  }
  if ((input.memorialName || input.memorialYears) && (!study || style.id !== "C5")) {
    throw new AppError("Choose Name & Dates to add a dedication.");
  }
  const caption = memorialCaption(input.memorialName, input.memorialYears);
  if (input.files.length < 1) throw new AppError("Upload a photo to continue.");
  if (input.files.length > 1) throw new AppError("Upload one photo at a time.");

  await verifyTurnstile({ token: input.turnstileToken, ip: input.ip });
  await screenUpload();

  const source = input.files[0]!;
  const detected = validateUpload(source.bytes);
  const convertedHeic = detected === "image/heic";
  const decoded = convertedHeic ? await convertHeicToJpeg(source.bytes) : source.bytes;
  // Bake EXIF orientation and strip ALL metadata (EXIF, GPS, XMP) before anything is stored or sent.
  const normalized = await normalizePhoto(decoded);
  const bytes = caption ? await addDedication(normalized.bytes, caption) : normalized.bytes;
  const mimeType: ImageMimeType = "image/jpeg";

  const store = input.store ?? getRateLimitStore();
  const now = input.now ?? new Date();
  await purgeExpiredCustomerFiles(now);

  const provider = getImageProvider();
  const budgetCost = provider.name === "gemini" ? aiPreviewCostUsd() : 0;
  const costMicroUsd = Math.round(budgetCost * 1_000_000);
  const redis = getRedis();
  let reservedBudget = false;
  let previewNum = 0;
  try {
    if (redis && !input.store) {
      // Atomic Redis Lua quota: 2/session, 10/IP/day, $25/day micro-USD, refundable on failure.
      const result = await reservePreview(redis, { sessionId: input.sessionId, ip: input.ip, costMicroUsd });
      if (result === "SESSION") throw new AppError("That's both free previews. Pick your favorite and make it real.", 429, "PREVIEW_LIMIT");
      if (result === "NETWORK") throw new AppError("Too many previews from this network today.", 429, "PREVIEW_NETWORK_LIMIT");
      if (result === "BUDGET") throw new AppError("High demand right now, leave your email.", 503, "AI_BUDGET_EXCEEDED");
      previewNum = await redis.incr(`preview:session:${input.sessionId}`);
      await redis.expire(`preview:session:${input.sessionId}`, 86_400);
    } else {
      if (budgetCost > 0) {
        await reserveAiBudget(store, budgetCost, aiDailyBudgetUsd(), now);
        reservedBudget = true;
      }
      const counts = await consumePreviewAttempt(store, { sessionId: input.sessionId, ip: input.ip });
      previewNum = counts.sessionCount;
    }

    const id = createId();
    const relativePath = `uploads/${id}-0.${extensionForMime(mimeType)}`;
    await writeDataFile(relativePath, bytes);

    const job: PreviewJob = {
      id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deleteAfter: unpurchasedDeleteAfter(now).toISOString(),
      sessionId: input.sessionId,
      clientIp: input.ip.slice(0, 64),
      styleId: style.id,
      ...(study && { provider: "mock", model: LOCAL_STUDY } as const),
      status: "queued",
      uploads: [{ relativePath, mimeType, bytes: bytes.length }],
      previewNum,
      fulfillmentStatus: "idle",
    };
    await writeJob(job);
    return {
      id,
      status: "queued",
      previewNum,
      upload: {
        mimeType,
        bytes: bytes.length,
        sizeKb: Math.max(1, Math.round(bytes.length / 1024)),
        convertedHeic,
      },
    };
  } catch (error) {
    if (reservedBudget) await releaseAiBudget(store, budgetCost, now).catch(() => undefined);
    throw error;
  }
}

export async function retryPreview(
  id: string,
  options: { store?: RateLimitStore; now?: Date } = {},
): Promise<void> {
  const job = await readJob(id);
  if (!job) throw new AppError("Preview not found.", 404);
  if (job.model === LOCAL_STUDY && !flowsEnabled()) throw new AppError("Preview not found.", 404);
  if (Date.parse(job.deleteAfter) <= Date.now()) throw new AppError("Preview expired.", 410);
  if (job.status === "ready") return;
  if (job.status === "queued") return;
  const age = Date.now() - Date.parse(job.updatedAt);
  if (job.status === "processing" && age < 120_000) {
    throw new AppError("This preview is still being made.", 409);
  }

  const store = options.store ?? getRateLimitStore();
  const now = options.now ?? new Date();
  const provider = getImageProvider();
  const budgetCost = provider.name === "gemini" ? aiPreviewCostUsd() : 0;
  if (budgetCost > 0) await reserveAiBudget(store, budgetCost, aiDailyBudgetUsd(), now);

  job.status = "queued";
  job.error = undefined;
  job.errorCode = undefined;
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
    job.errorCode = undefined;
    job.updatedAt = new Date().toISOString();
    await writeJob(job);

    try {
      const style = getStyle(job.styleId);
      if (!style) throw new AppError("That style is no longer available.");
      const study = job.model === LOCAL_STUDY;
      const provider = getImageProvider();
      // Never send a queued local photo to a live provider after a configuration change.
      if ((study && (!flowsEnabled() || provider.name !== "mock")) || (!study && !style.prompt)) {
        throw new AppError("This test preview is not available here.");
      }
      const images = [];
      for (const file of job.uploads) {
        images.push({
          mimeType: file.mimeType as ImageMimeType,
          bytes: await readDataFile(file.relativePath),
        });
      }
      const generated = study ? await localStudy(images[0]!.bytes, style.id) : await provider.generate({
        label: style.name,
        prompt: style.prompt,
        images,
        imageSize: "2K",
      });
      // Keep the unwatermarked generation privately for the post-purchase Topaz upscale.
      const originalPath = `originals/${job.id}.${originalExtension(generated.mimeType)}`;
      await writeDataFile(originalPath, generated.bytes);
      const previewBytes = await toWatermarkedPreview(generated.bytes, study && job.styleId === "C5");
      const relativePath = `previews/${job.id}.jpg`;
      await writeDataFile(relativePath, previewBytes);
      const fresh = await readJob(id);
      if (!fresh) return;
      const completedAt = new Date();
      fresh.status = "ready";
      fresh.error = undefined;
      fresh.errorCode = undefined;
      fresh.provider = generated.provider;
      fresh.model = generated.model;
      fresh.originalPreview = {
        relativePath: originalPath,
        mimeType: generated.mimeType,
        bytes: generated.bytes.length,
      };
      fresh.preview = {
        relativePath,
        mimeType: "image/jpeg",
        bytes: previewBytes.length,
      };
      fresh.previewCompletedAt = completedAt.toISOString();
      fresh.loadTimeMs = Math.max(0, completedAt.getTime() - Date.parse(fresh.createdAt));
      fresh.updatedAt = completedAt.toISOString();
      await writeJob(fresh);
      if (study) {
        // Keep only the private processed portrait and its watermarked proof.
        // If deletion fails, retain the file reference so the regular purge can retry it.
        for (const upload of fresh.uploads) await deleteDataFile(upload.relativePath).catch(() => undefined);
      }
    } catch (error) {
      const fresh = await readJob(id);
      if (!fresh) return;
      fresh.status = "failed";
      fresh.error = safeErrorMessage(error);
      fresh.errorCode = error instanceof AppError ? error.code : undefined;
      fresh.updatedAt = new Date().toISOString();
      await writeJob(fresh);
      // A failed generation never consumes a free preview. The daily AI budget is not refunded.
      if (fresh.clientIp) {
        const redis = getRedis();
        if (redis) {
          const refunded = await refundPreview(redis, { sessionId: fresh.sessionId, ip: fresh.clientIp, costMicroUsd: Math.round(aiPreviewCostUsd() * 1_000_000) }, id).catch(() => false);
          if (refunded) await redis.decr(`preview:session:${fresh.sessionId}`).catch(() => undefined);
        } else {
          await refundPreviewAttempt(getRateLimitStore(), {
            sessionId: fresh.sessionId,
            ip: fresh.clientIp,
          }).catch(() => undefined);
        }
      }
    }
  });
}
