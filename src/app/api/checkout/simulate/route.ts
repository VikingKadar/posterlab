import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import { jsonError } from "@/lib/http";
import { isJobId } from "@/lib/ids";
import { readJob } from "@/lib/jobs";
import { parseShippingAddress } from "@/lib/shipping";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (process.env.STRIPE_SECRET_KEY) {
      throw new AppError("Simulated checkout is off while Stripe is configured.", 403);
    }
    const body = (await request.json()) as { previewId?: string; shipping?: unknown };
    const previewId = body.previewId ?? "";
    if (!isJobId(previewId)) throw new AppError("Preview not found.", 404);
    const job = await readJob(previewId);
    if (!job) throw new AppError("Preview not found.", 404);
    if (!job.checkout || job.checkout.mode !== "mock") {
      throw new AppError("Start checkout first so the offer is confirmed.", 409);
    }
    const shipping = parseShippingAddress(body.shipping);
    const result = await fulfillPaidPreview({
      previewId,
      stripeSessionId: job.checkout.sessionId,
      shipping,
      checkoutMode: "mock",
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.retry ? 502 : 400 });
    }
    return NextResponse.json({
      ok: true,
      redirect: `/success?session_id=${encodeURIComponent(job.checkout.sessionId)}`,
    });
  } catch (error) {
    return jsonError(error);
  }
}
