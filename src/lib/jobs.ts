import { unpurchasedDeleteAfter, purchasedDeleteAfter } from "@/lib/env";
import { getJobStore, RedisJobStore } from "@/lib/job-store";
import { getStyle, isStyleId } from "@/lib/styles";
import { deleteDataFile } from "@/lib/storage";
import { PRODUCT } from "@/lib/product";
import type { PaidSession, PreviewJob, PublicPreview } from "@/lib/types";
import { withRedisLockRetry } from "@/server/redis";

const locks = new Map<string, Promise<unknown>>();

export function withJobLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const store = getJobStore();
  if (store instanceof RedisJobStore) {
    // Cross-instance lock so concurrent serverless instances serialize instead of overwriting.
    return withRedisLockRetry(store.redis, `job:${id}`, 30, task);
  }
  const previous = locks.get(id) ?? Promise.resolve();
  const current = previous.then(task, task);
  // Only the caller owns the rejection. A settled tail must release its own slot.
  const release = () => { if (locks.get(id) === tail) locks.delete(id); };
  const tail = current.then(release, release);
  locks.set(id, tail);
  return current;
}

export async function writeJob(job: PreviewJob): Promise<void> {
  await getJobStore().writeJob(job);
}

export async function readJob(id: string): Promise<PreviewJob | null> {
  return getJobStore().readJob(id);
}

export async function deleteJob(id: string): Promise<void> {
  await getJobStore().deleteJob(id);
}

export async function listJobs(): Promise<PreviewJob[]> {
  return getJobStore().listJobs();
}

export async function findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null> {
  return getJobStore().findJobByCheckoutSession(sessionId);
}

/** Used by the (optional) Artelo delivery webhook to begin the 30-day purchased-photo clock. */
export async function markDeliveredByArteloOrderId(
  arteloOrderId: string,
  deliveredAt = new Date(),
): Promise<PreviewJob | null> {
  for (const job of await listJobs()) {
    if (job.artelo?.orderId === arteloOrderId || job.artelo?.id === arteloOrderId) {
      return withJobLock(job.id, async () => {
        const fresh = await readJob(job.id);
        if (!fresh) return null;
        if (!fresh.paidAt) return fresh;
        fresh.deliveredAt ??= deliveredAt.toISOString();
        fresh.updatedAt = new Date().toISOString();
        await writeJob(fresh);
        return fresh;
      });
    }
  }
  return null;
}

/** Count jobs created by this visitor cookie in the rolling 24h preview window. */
export async function countPreviewsUsedBySession(sessionId: string, now = new Date()): Promise<number> {
  const cutoff = now.getTime() - 24 * 60 * 60 * 1000;
  let used = 0;
  for (const job of await listJobs()) {
    if (job.sessionId !== sessionId || job.status === "failed") continue;
    const created = Date.parse(job.createdAt);
    if (Number.isFinite(created) && created > cutoff) used += 1;
  }
  return used;
}

export function previewsLeftFor(sessionId: string, used: number): number {
  return Math.max(0, PRODUCT.previewsPerVisitor - Math.min(used, PRODUCT.previewsPerVisitor));
}

export function paidSessionFor(job: PreviewJob, sessionId: string): PaidSession | undefined {
  return job.paidSessions?.find((paid) => paid.sessionId === sessionId);
}

/** A second payment is evidence for support, never authority over the first order. */
export function isPrimaryPayment(job: PreviewJob, sessionId: string): boolean {
  return Boolean(sessionId && job.paidAt && !job.paymentHold && job.checkout?.sessionId === sessionId && !paidSessionFor(job, sessionId)?.needsReview);
}

/** A missing delivery signal never starts the paid retention clock. */
export function purchasedFilesAvailable(job: PreviewJob, now = Date.now()): boolean {
  return !job.deliveredAt || purchasedDeleteAfter(new Date(job.deliveredAt)).getTime() > now;
}

export function toPublicPreview(job: PreviewJob, sessionId?: string): PublicPreview {
  const style = isStyleId(job.styleId) ? getStyle(job.styleId) : undefined;
  const paid = Boolean(job.paidAt);
  const session = sessionId ? paidSessionFor(job, sessionId) : undefined;
  const selection = session?.selection ?? job.checkout?.selection ?? null;
  const digitalBump = selection?.digitalBump ?? false;
  const primary = Boolean(sessionId && isPrimaryPayment(job, sessionId));
  const needsReview = Boolean(session && !primary);
  const canDownload = primary && purchasedFilesAvailable(job) && !job.refundRequestedAt &&
    !job.cancelledAt && job.fulfillmentStatus !== "cancelled";
  const deadline = retentionDeadline(job);
  const deleteAfter = deadline !== null && Number.isFinite(deadline) ? new Date(deadline).toISOString() : null;
  return {
    id: job.id,
    createdAt: job.createdAt,
    deleteAfter,
    styleId: job.styleId,
    styleName: style?.name ?? "Portrait",
    status: job.status,
    error: job.error,
    errorCode: job.errorCode,
    hasPreview: Boolean(job.preview),
    paid,
    fulfillmentStatus: primary ? job.fulfillmentStatus : "idle",
    fulfillmentError: primary ? job.fulfillmentError : undefined,
    artelo: primary && job.artelo
      ? {
          mode: job.artelo.mode,
          id: job.artelo.id,
          status: job.artelo.status,
          isTestOrder: job.artelo.isTestOrder,
        }
      : null,
    checkoutMode: job.checkout?.mode ?? null,
    checkoutSessionId: primary ? sessionId! : null,
    previewNum: job.previewNum ?? null,
    previewsLeft: Math.max(0, PRODUCT.previewsPerVisitor - (job.previewNum ?? 1)),
    loadTimeMs: job.loadTimeMs ?? null,
    giftRevealReady: Boolean(canDownload && job.giftReveal),
    digitalFileReady: Boolean(canDownload && (digitalBump || selection?.digitalOnly) && job.print),
    orderSelection: selection,
    needsReview,
    purchaseEventId: primary ? job.orderTracking?.purchaseEventId ?? null : null,
    expectedDelivery: primary ? job.expectedDelivery ?? null : null,
  };
}

function retentionDeadline(job: PreviewJob): number | null {
  if (job.paidAt) return job.deliveredAt ? purchasedDeleteAfter(new Date(job.deliveredAt)).getTime() : null;
  const recorded = Date.parse(job.deleteAfter);
  const maximum = unpurchasedDeleteAfter(new Date(job.createdAt)).getTime();
  return Number.isFinite(recorded) ? Math.min(recorded, maximum) : maximum;
}

type PurgeResult = {
  jobs: number;
  files: number;
  failedFiles?: number;
  failedJobs?: number;
  heldJobs?: number;
  awaitingDigitalDelivery?: number;
};

const fileFields = ["originalPreview", "preview", "print", "giftReveal"] as const;

/** Call only under the job lock. Only confirmed paths may be forgotten. */
async function removeFiles(job: PreviewJob, result: PurgeResult, uploadsOnly: boolean): Promise<boolean> {
  const paths = new Set(job.uploads.map((upload) => upload.relativePath));
  for (const field of fileFields) {
    const file = job[field];
    if (!file) continue;
    if (uploadsOnly) paths.delete(file.relativePath);
    else paths.add(file.relativePath);
  }
  const cleared = new Set<string>();
  for (const path of paths) {
    try {
      const state = await deleteDataFile(path);
      if (state !== "deleted" && state !== "missing") throw new Error("Unconfirmed removal");
      if (state === "deleted") result.files++;
      cleared.add(path);
    } catch {
      // Preserve the path for the next sweep. Do not log paths or provider messages.
      result.failedFiles = (result.failedFiles ?? 0) + 1;
    }
  }
  if (cleared.size) {
    job.uploads = job.uploads.filter((upload) => !cleared.has(upload.relativePath));
    for (const field of fileFields) {
      if (job[field] && cleared.has(job[field].relativePath)) delete job[field];
    }
    // Checkpoint before deleting metadata, including if the metadata delete later fails.
    await writeJob(job);
  }
  return cleared.size === paths.size;
}

/** Called under the preview lock after persisting the finished portrait. */
export async function removeProcessedUploads(job: PreviewJob): Promise<void> {
  const result = { jobs: 0, files: 0 };
  try {
    if (await removeFiles(job, result, true)) return;
  } catch {
    // Keep a finished preview usable even when its cleanup checkpoint failed.
  }
  console.error("[preview] upload cleanup incomplete, retry required");
}

function cleanupAction(job: PreviewJob, now: number) {
  const due = retentionDeadline(job);
  const expired = due !== null && (!Number.isFinite(due) || due <= now);
  if (job.needsReview || job.paidSessions?.some((payment) => payment.needsReview || !job.paidAt) ||
      (job.refundRequestedAt && !job.refundId)) return expired ? "hold" : "skip";
  if (expired) {
    if (!Number.isFinite(due) || job.status === "processing" || job.fulfillmentStatus === "generating") return "hold";
    return "purge";
  }
  if (job.uploads.length && job.status === "ready" && job.previewCompletedAt && job.originalPreview && job.preview) {
    return "uploads";
  }
  return "skip";
}

/** Cron and preview starts can overlap. A stale list entry never authorizes deletion. */
export async function purgeExpiredCustomerFiles(now = new Date()): Promise<PurgeResult> {
  const result: PurgeResult = { jobs: 0, files: 0 };
  const time = now.getTime();
  if (!Number.isFinite(time)) throw new Error("Invalid cleanup time");
  for (const candidate of await listJobs()) {
    if (candidate.paidAt && !candidate.deliveredAt && candidate.checkout?.selection.digitalOnly &&
        purchasedDeleteAfter(new Date(candidate.paidAt)).getTime() <= time) {
      // Flag overdue uncollected purchases. Payment itself cannot prove file delivery.
      result.awaitingDigitalDelivery = (result.awaitingDigitalDelivery ?? 0) + 1;
    }
    try {
      if (cleanupAction(candidate, time) === "skip") continue;
      await withJobLock(candidate.id, async () => {
        const job = await readJob(candidate.id);
        if (!job) return;
        const action = cleanupAction(job, time);
        if (action === "skip") return;
        if (action === "hold") {
          result.heldJobs = (result.heldJobs ?? 0) + 1;
          return;
        }
        if (!(await removeFiles(job, result, action === "uploads"))) {
          result.failedJobs = (result.failedJobs ?? 0) + 1;
          return;
        }
        if (action === "purge") {
          await deleteJob(job.id);
          result.jobs++;
        }
      });
    } catch {
      // A single unavailable object or job store must not strand unrelated work.
      result.failedJobs = (result.failedJobs ?? 0) + 1;
    }
  }
  return result;
}
