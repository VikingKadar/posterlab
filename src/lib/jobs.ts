import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { unpurchasedDeleteAfter, purchasedDeleteAfter } from "@/lib/env";
import { getStyle, isStyleId } from "@/lib/styles";
import { dataDir, deleteDataFile, resolveDataPath } from "@/lib/storage";
import { PRODUCT } from "@/lib/product";
import type { PaidSession, PreviewJob, PublicPreview } from "@/lib/types";
import { isJobId } from "@/lib/ids";

const locks = new Map<string, Promise<unknown>>();

export function withJobLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve();
  const current = previous.then(task, task);
  locks.set(
    id,
    current.finally(() => {
      if (locks.get(id) === current) locks.delete(id);
    }),
  );
  return current;
}

function jobPath(id: string): string {
  if (!isJobId(id)) throw new Error("Invalid preview id");
  return resolveDataPath(path.join("jobs", `${id}.json`));
}

export async function writeJob(job: PreviewJob): Promise<void> {
  const full = jobPath(job.id);
  await mkdir(path.dirname(full), { recursive: true });
  const temporary = `${full}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(job));
  await rename(temporary, full);
}

export async function readJob(id: string): Promise<PreviewJob | null> {
  if (!isJobId(id)) return null;
  try {
    const raw = await readFile(jobPath(id), "utf8");
    return JSON.parse(raw) as PreviewJob;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function listJobs(): Promise<PreviewJob[]> {
  const directory = path.join(dataDir(), "jobs");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const jobs: PreviewJob[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const job = await readJob(name.slice(0, -".json".length));
    if (job) jobs.push(job);
  }
  return jobs;
}

export async function findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null> {
  if (!sessionId || sessionId.length > 200) return null;
  for (const job of await listJobs()) {
    if (job.checkout?.sessionId === sessionId) return job;
    // A paid older tab is recorded even when a newer open session exists.
    if (job.paidSessions?.some((paid) => paid.sessionId === sessionId)) return job;
  }
  return null;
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
    if (job.sessionId !== sessionId) continue;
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

export function toPublicPreview(job: PreviewJob, sessionId?: string): PublicPreview {
  const style = isStyleId(job.styleId) ? getStyle(job.styleId) : undefined;
  const paid = Boolean(job.paidAt);
  const session = sessionId ? paidSessionFor(job, sessionId) : undefined;
  const selection = session?.selection ?? job.checkout?.selection ?? null;
  const digitalBump = selection?.digitalBump ?? false;
  const needsReview = session?.needsReview ?? Boolean(job.needsReview);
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
    fulfillmentStatus: job.fulfillmentStatus,
    fulfillmentError: job.fulfillmentError,
    artelo: job.artelo
      ? {
          mode: job.artelo.mode,
          id: job.artelo.id,
          status: job.artelo.status,
          isTestOrder: job.artelo.isTestOrder,
        }
      : null,
    checkoutMode: job.checkout?.mode ?? null,
    checkoutSessionId: session?.sessionId ?? job.checkout?.sessionId ?? null,
    previewNum: job.previewNum ?? null,
    previewsLeft: Math.max(0, PRODUCT.previewsPerVisitor - (job.previewNum ?? 1)),
    loadTimeMs: job.loadTimeMs ?? null,
    giftRevealReady: Boolean(job.giftReveal),
    digitalFileReady: Boolean(paid && digitalBump && job.print),
    orderSelection: selection,
    needsReview,
  };
}

async function unlinkIfExists(relativePath: string): Promise<boolean> {
  try {
    await unlink(resolveDataPath(relativePath));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return false;
  }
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
    if (await unlinkIfExists(path.join("jobs", `${job.id}.json`))) jobs += 1;
  }
  return { jobs, files };
}
