import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, isPrimaryPayment, paidSessionFor, toPublicPreview } from "@/lib/jobs";
import { hasPaymentHold } from "@/lib/payment-hold";
import { canCancelOrder } from "@/app/api/orders/order-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId || sessionId.length > 200) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    const headers = { "Cache-Control": "private, no-store" };
    if ((!job?.paidAt || job.paymentHold) && /^cs_[a-zA-Z0-9_]+$/.test(sessionId) && await hasPaymentHold(sessionId)) {
      return NextResponse.json({ paid: true, needsReview: true, canCancel: false }, { headers });
    }
    if (!job) throw new AppError("Order not found.", 404);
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
    const saved = paidSessionFor(job, sessionId)?.amountCents ?? job.checkout?.amountCents;
    const total = saved !== undefined && Number.isSafeInteger(saved) && saved > 0 ? saved : undefined;
    return NextResponse.json({
      ...toPublicPreview(job, sessionId),
      testTotalCents: job.checkout?.mode === "mock" ? total : undefined,
      paidTotalCents: job.checkout?.mode === "stripe" ? total : undefined,
      canCancel: canCancelOrder(job, sessionId),
    }, { headers });
  } catch (error) {
    return jsonError(error);
  }
}
