import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession } from "@/lib/jobs";
import { ownsActiveOrder } from "@/app/api/orders/order-access";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    if (!job || !ownsActiveOrder(job, sessionId) || !job.giftReveal) throw new AppError("Gift Reveal is not ready.", 404);
    const bytes = await readDataFile(job.giftReveal.relativePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.length),
        "Content-Disposition": 'inline; filename="posterlab-gift-reveal.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
