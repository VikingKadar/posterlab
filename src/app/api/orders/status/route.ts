import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { posterlabOrderId } from "@/lib/ids";
import { isPrimaryPayment, listJobs, toPublicPreview } from "@/lib/jobs";
import { SUPPORT_EMAIL } from "@/lib/site-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { orderId?: unknown; email?: unknown };
    const orderId = typeof body.orderId === "string" ? body.orderId.trim().toLowerCase() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!orderId || !email) throw new AppError("Enter the order number and email.", 400);

    for (const job of await listJobs()) {
      if (!job.checkout || !isPrimaryPayment(job, job.checkout.sessionId)) continue;
      const matchesId = posterlabOrderId(job.id).toLowerCase() === orderId || job.id.toLowerCase() === orderId.replace(/^pl/, "");
      const matchesEmail = job.shipping?.email.trim().toLowerCase() === email;
      if (!matchesId || !matchesEmail) continue;
      const preview = toPublicPreview(job, job.checkout?.sessionId);
      return NextResponse.json({
        orderId: posterlabOrderId(job.id),
        styleName: preview.styleName,
        fulfillmentStatus: preview.fulfillmentStatus,
        expectedDelivery: preview.expectedDelivery,
        paid: preview.paid,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }

    throw new AppError(`We couldn't find that order. Check the number in your confirmation email, or write to ${SUPPORT_EMAIL}.`, 404);
  } catch (error) {
    return jsonError(error);
  }
}
