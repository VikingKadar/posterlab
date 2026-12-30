import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/env";
import { previewError, previewHeaders, requireOwnedPreview } from "@/lib/preview-access";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import { requestGrant, sameOrigin } from "@/lib/privacy-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      previewId?: string;
      frame?: unknown;
      pack?: unknown;
      digitalBump?: unknown;
      digitalOnly?: unknown;
    };
    const { id: previewId } = await requireOwnedPreview(body.previewId);
    const grant = sameOrigin(request) ? await requestGrant(request.headers) : null;
    const checkout = await createCheckoutForPreview({
      previewId,
      origin: appOrigin(request),
      selection: {
        frame: body.frame,
        pack: body.pack,
        digitalBump: body.digitalBump,
        digitalOnly: body.digitalOnly,
      },
      privacyRef: grant?.ref,
    });
    return NextResponse.json(checkout, { headers: previewHeaders });
  } catch (error) {
    return previewError(error);
  }
}
