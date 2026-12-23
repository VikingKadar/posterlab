import { cookies } from "next/headers";
import { countPreviewsUsedBySession } from "@/lib/jobs";
import { PRODUCT } from "@/lib/product";
import { previewLimits } from "@/lib/rate-limit";
import { getRedis } from "@/lib/redis";
import { SESSION_COOKIE } from "@/lib/session";

/** Read the current visitor's session, never the number on an older job or a shared link. */
export async function remainingPreviews(): Promise<number | null> {
  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  const redis = getRedis();
  const limit = redis ? PRODUCT.previewsPerVisitor : previewLimits().sessionMax;
  if (!sessionId || !/^[a-f0-9]{32}$/.test(sessionId)) return limit;
  try {
    const used = redis
      ? Number(await redis.get<number>("quota:s:" + sessionId) ?? 0)
      : await countPreviewsUsedBySession(sessionId);
    return Number.isInteger(used) && used >= 0 ? Math.max(0, limit - used) : null;
  } catch {
    // Hide the count if it can't be verified. Upload still enforces the quota.
    return null;
  }
}
