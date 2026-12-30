import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, isPrimaryPayment, paidSessionFor, toPublicPreview } from "@/lib/jobs";
import { canCancelOrder } from "@/app/api/orders/order-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId || sessionId.length > 200) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    if (!job) throw new AppError("Order not found.", 404);
    const headers = { "Cache-Control": "private, no-store" };
    if (!isPrimaryPayment(job, sessionId)) {
      const payment = paidSessionFor(job, sessionId);
      if (payment?.needsReview) {
        // A second payment has no rights to the primary receipt, files or preview link.
        return NextResponse.json({
          paid: true, needsReview: true, canCancel: false, orderSelection: payment.selection,
        }, { headers });
      }
      if (job.paidAt || job.checkout?.sessionId !== sessionId) throw new AppError("Order not found.", 404);
      return NextResponse.json({ paid: false, needsReview: false, canCancel: false }, { headers });
    }
    if (job.refundRequestedAt) {
      return NextResponse.json({ paid: true, needsReview: true, cancellationPending: true, canCancel: false }, { headers });
    }
    const testTotalCents = job.checkout?.mode === "mock"
      ? paidSessionFor(job, sessionId)?.amountCents ?? job.checkout.amountCents : undefined;
    return NextResponse.json({ ...toPublicPreview(job, sessionId), testTotalCents, canCancel: canCancelOrder(job, sessionId) }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}
