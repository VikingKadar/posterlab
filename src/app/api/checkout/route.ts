import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { clientIp, jsonError } from "@/lib/http";
import { isJobId } from "@/lib/ids";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import { fbcFromFbclid, readCookie } from "@/lib/tracking";
import { sanitizeAttribution } from "@/lib/tracking-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      previewId?: string;
      frame?: unknown;
      pack?: unknown;
      digitalBump?: unknown;
      attribution?: unknown;
    };
    const previewId = body.previewId ?? "";
    if (!isJobId(previewId)) throw new AppError("Preview not found.", 404);
    const attribution = sanitizeAttribution(body.attribution);
    const cookieHeader = request.headers.get("cookie");
    const trackingContext = {
      ip: clientIp(request.headers),
      userAgent: request.headers.get("user-agent") ?? undefined,
      fbp: readCookie(cookieHeader, "_fbp"),
      fbc:
        readCookie(cookieHeader, "_fbc") ??
        fbcFromFbclid(
          typeof attribution.fbclid === "string" ? attribution.fbclid : undefined,
          attribution.fbclid_ts,
        ),
    };
    const checkout = await createCheckoutForPreview({
      previewId,
      origin: appOrigin(request),
      selection: { frame: body.frame, pack: body.pack, digitalBump: body.digitalBump },
      attribution,
      trackingContext,
    });
    return NextResponse.json(checkout);
  } catch (error) {
    return jsonError(error);
  }
}
