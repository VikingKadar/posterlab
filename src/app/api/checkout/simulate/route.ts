import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { testShipping } from "@/app/checkout/mock/test-shipping";
import { flowsEnabled } from "@/lib/flows-mode";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import { assertMockCheckoutVersion, mockCheckoutEnabled } from "@/lib/mock-checkout";
import { previewError, previewHeaders, requireOwnedPreview } from "@/lib/preview-access";
import { parseShippingAddress } from "@/lib/shipping";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!mockCheckoutEnabled()) {
      throw new AppError("Test checkout is unavailable with these payment, printing or email settings.", 403);
    }
    const body = (await request.json()) as { previewId?: string; version?: unknown; shipping?: unknown };
    const job = await requireOwnedPreview(body.previewId);
    assertMockCheckoutVersion(job.checkout, body.version);
    // The local flow never uses browser-supplied contact details.
    const shipping = parseShippingAddress(flowsEnabled() ? testShipping : body.shipping);
    const result = await fulfillPaidPreview({
      previewId: job.id,
      stripeSessionId: job.checkout.sessionId,
      mockCheckoutVersion: job.checkout.eventId,
      shipping,
      checkoutMode: "mock",
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.retry ? 502 : 400, headers: previewHeaders });
    }
    return NextResponse.json({
      ok: true,
      redirect: `/success?session_id=${encodeURIComponent(job.checkout.sessionId)}`,
    }, { headers: previewHeaders });
  } catch (error) {
    return previewError(error);
  }
}
