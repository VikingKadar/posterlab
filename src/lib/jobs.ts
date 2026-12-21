import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStyle } from "@/lib/styles";
import { dataDir, resolveDataPath } from "@/lib/storage";
import type { PreviewJob, PublicPreview } from "@/lib/types";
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

export async function findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null> {
  const directory = path.join(dataDir(), "jobs");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const job = await readJob(name.slice(0, -".json".length));
    if (job?.checkout?.sessionId === sessionId) return job;
  }
  return null;
}

export function toPublicPreview(job: PreviewJob): PublicPreview {
  const style = getStyle(job.styleId);
  return {
    id: job.id,
    createdAt: job.createdAt,
    deleteAfter: job.deleteAfter,
    styleId: job.styleId,
    styleName: style?.name ?? "Portrait",
    status: job.status,
    error: job.error,
    hasPreview: Boolean(job.preview),
    paid: Boolean(job.paidAt),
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
    checkoutSessionId: job.checkout?.sessionId ?? null,
  };
}

export async function purgeExpiredCustomerFiles(now = new Date()): Promise<{ jobs: number; files: number }> {
  const directory = path.join(dataDir(), "jobs");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { jobs: 0, files: 0 };
    throw error;
  }

  let jobs = 0;
  let files = 0;
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -".json".length);
    const job = await readJob(id);
    if (!job) continue;
    if (Number.isNaN(Date.parse(job.deleteAfter)) || Date.parse(job.deleteAfter) > now.getTime()) continue;
    if (job.status === "processing" || job.fulfillmentStatus === "generating") continue;

    const paths = [
      ...job.uploads.map((file) => file.relativePath),
      job.preview?.relativePath,
      job.print?.relativePath,
    ].filter((value): value is string => Boolean(value));

    for (const relativePath of paths) {
      try {
        await unlink(resolveDataPath(relativePath));
        files += 1;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    await unlink(jobPath(job.id));
    jobs += 1;
  }
  return { jobs, files };
}
