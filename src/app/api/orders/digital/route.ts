import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, readJob, withJobLock, writeJob } from "@/lib/jobs";
import { ownsActiveOrder } from "@/app/api/orders/order-access";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only the active primary payment may download its digital purchase. */
export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    if (!job || !ownsActiveOrder(job, sessionId) || !job.print) throw new AppError("Your download is not ready yet.", 404);
    const selection = job.checkout?.selection;
    const digitalBump = Boolean(selection?.digitalBump || selection?.digitalOnly);
    if (!digitalBump) throw new AppError("This order did not include the digital file.", 403);
    const bytes = await readDataFile(job.print.relativePath);
    const response = new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
        "Content-Disposition": `attachment; filename="posterlab-${job.styleId}-12x16-300dpi.jpg"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
    // A JPEG served by the server starts the retention period for file-only orders.
    // This is not proof the browser saved it. Do not infer a refund decision from it.
    if (selection?.digitalOnly && !job.deliveredAt && request.method === "GET" && !request.signal.aborted &&
        ![request.headers.get("purpose"), request.headers.get("sec-purpose")].some((h) => h?.includes("prefetch"))) {
      await withJobLock(job.id, async () => {
        const fresh = await readJob(job.id);
        if (!fresh || !ownsActiveOrder(fresh, sessionId) || !fresh.checkout?.selection.digitalOnly ||
            fresh.print?.relativePath !== job.print?.relativePath) throw new AppError("Download unavailable.", 404);
        if (fresh.deliveredAt) return;
        fresh.deliveredAt = new Date().toISOString();
        fresh.updatedAt = fresh.deliveredAt;
        await writeJob(fresh);
      });
    }
    return response;
  } catch (error) {
    return jsonError(error instanceof AppError ? error : new AppError("Download unavailable.", 503));
  }
}
