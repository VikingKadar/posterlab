import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import { isJobId } from "@/lib/ids";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { previewId?: string };
    const previewId = body.previewId ?? "";
    if (!isJobId(previewId)) throw new AppError("Preview not found.", 404);
    const checkout = await createCheckoutForPreview({
      previewId,
      origin: appOrigin(request),
    });
    return NextResponse.json(checkout);
  } catch (error) {
    return jsonError(error);
  }
}
