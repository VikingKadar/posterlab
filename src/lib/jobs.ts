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
  return Boolean(sessionId && job.paidAt && job.checkout?.sessionId === sessionId && !paidSessionFor(job, sessionId)?.needsReview);
}

export function toPublicPreview(job: PreviewJob, sessionId?: string): PublicPreview {
  const style = isStyleId(job.styleId) ? getStyle(job.styleId) : undefined;
  const paid = Boolean(job.paidAt);
  const session = sessionId ? paidSessionFor(job, sessionId) : undefined;
  const selection = session?.selection ?? job.checkout?.selection ?? null;
  const digitalBump = selection?.digitalBump ?? false;
  const primary = Boolean(sessionId && isPrimaryPayment(job, sessionId));
  const needsReview = Boolean(session && !primary);
  const canDownload = primary && !job.refundRequestedAt && !job.cancelledAt && job.fulfillmentStatus !== "cancelled";
  const deleteAfter = paid
    ? job.deliveredAt
      ? purchasedDeleteAfter(new Date(job.deliveredAt)).toISOString()
      : null
    : job.deleteAfter;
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

/**
 * Deletes customer files when due.
 * - Unpurchased: default 48h after creation (configurable 24–72h).
 * - Purchased: 30 days after the delivery date was recorded. Until then the job is kept.
 * Safe to call from the daily Vercel Cron and opportunistically when a preview starts.
 */
export async function purgeExpiredCustomerFiles(now = new Date()): Promise<{ jobs: number; files: number }> {
  let jobs = 0;
  let files = 0;
  for (const job of await listJobs()) {
    if (job.status === "processing" || job.fulfillmentStatus === "generating") continue;

    let due: number;
    if (job.paidAt) {
      if (!job.deliveredAt) continue;
      due = purchasedDeleteAfter(new Date(job.deliveredAt)).getTime();
    } else {
      const recorded = Date.parse(job.deleteAfter);
      due = Number.isFinite(recorded)
        ? recorded
        : unpurchasedDeleteAfter(new Date(job.createdAt)).getTime();
    }
    if (due > now.getTime()) continue;

    const paths = [
      ...job.uploads.map((file) => file.relativePath),
      job.originalPreview?.relativePath,
      job.preview?.relativePath,
      job.print?.relativePath,
      job.giftReveal?.relativePath,
    ].filter((value): value is string => Boolean(value));

    for (const relativePath of paths) {
      // Object files (uploads, previews, prints, gifts) live in private object storage.
      await deleteDataFile(relativePath).catch(() => undefined);
      files += 1;
    }
    await deleteJob(job.id);
    jobs += 1;
  }
  return { jobs, files };
}
