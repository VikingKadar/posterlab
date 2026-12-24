import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, paidSessionFor } from "@/lib/jobs";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Download the upscaled high-resolution file for orders that included the +$15 digital bump. */
export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    if (!job || !job.paidAt || !job.print) throw new AppError("Your download is not ready yet.", 404);
    // Each paid session sees its own digital entitlement (e.g. a second paid session with digital).
    const session = paidSessionFor(job, sessionId);
    const selection = session?.selection ?? job.checkout?.selection;
    const digitalBump = Boolean(selection?.digitalBump || selection?.digitalOnly);
    if (!digitalBump) throw new AppError("This order did not include the digital file.", 403);
    const bytes = await readDataFile(job.print.relativePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
        "Content-Disposition": `attachment; filename="posterlab-${job.styleId}-12x16-300dpi.jpg"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
