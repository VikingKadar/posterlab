import { cookies } from "next/headers";
import { purchasedDeleteAfter, unpurchasedDeleteAfter } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { flowsEnabled } from "@/lib/flows-mode";
import { jsonError } from "@/lib/http";
import { isJobId } from "@/lib/ids";
import { readJob } from "@/lib/jobs";
import { LOCAL_STUDY } from "@/lib/providers/local-study";
import { SESSION_COOKIE } from "@/lib/session";
import type { PreviewJob } from "@/lib/types";

export const previewHeaders = { "Cache-Control": "private, no-store" };

export function previewError(error: unknown) {
  const response = jsonError(error);
  response.headers.set("Cache-Control", previewHeaders["Cache-Control"]);
  return response;
}

/**
 * The upload cookie owns the preview. Neither a URL (even a signed reminder)
 * nor a checkout reference can substitute for it. Never issue a new cookie here.
 * Paid receipts and downloads use their own verified order access paths.
 */
export async function requireOwnedPreview(id: unknown): Promise<PreviewJob> {
  const missing = () => new AppError("Preview not found.", 404);
  if (typeof id !== "string" || !isJobId(id)) throw missing();
  const owner = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!owner || !isJobId(owner)) throw missing();
  const job = await readJob(id);
  if (!job || job.id !== id || job.sessionId !== owner) throw missing();
  if (job.model === LOCAL_STUDY && !flowsEnabled()) throw missing();

  // Check ownership before expiry so only the owner can distinguish an expired preview.
  if (job.paidAt && !job.deliveredAt) return job;
  const deadline = job.paidAt
    ? purchasedDeleteAfter(new Date(job.deliveredAt!)).getTime()
    : Math.min(Date.parse(job.deleteAfter), unpurchasedDeleteAfter(new Date(job.createdAt)).getTime());
  if (!Number.isFinite(deadline) || deadline <= Date.now()) {
    throw new AppError("Preview expired.", 410);
  }
  return job;
}

/** Render the same unavailable state for expired, missing and unrelated previews. */
export async function previewForPage(id: unknown): Promise<PreviewJob | null> {
  try {
    return await requireOwnedPreview(id);
  } catch (error) {
    if (error instanceof AppError && (error.status === 404 || error.status === 410)) return null;
    throw error;
  }
}
