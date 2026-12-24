import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { clientIp, jsonError } from "@/lib/http";
import { isJobId } from "@/lib/ids";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import {
  FIRST_TOUCH_COOKIE,
  LAST_TOUCH_COOKIE,
  lastTouchAttribution,
  mergeTouches,
  parseTouch,
  touchFromSearch,
} from "@/lib/attribution";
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
      digitalOnly?: unknown;
      attribution?: unknown;
      firstTouch?: unknown;
      lastTouch?: unknown;
    };
    const previewId = body.previewId ?? "";
    if (!isJobId(previewId)) throw new AppError("Preview not found.", 404);
    const cookieHeader = request.headers.get("cookie");
    const incoming = sanitizeAttribution(body.attribution);
    const attributionState = mergeTouches(
      parseTouch(readCookie(cookieHeader, FIRST_TOUCH_COOKIE) ?? JSON.stringify(body.firstTouch ?? {})),
      parseTouch(readCookie(cookieHeader, LAST_TOUCH_COOKIE) ?? JSON.stringify(body.lastTouch ?? {})),
      { ...incoming, ...touchFromSearch("") },
    );
    if (Object.keys(incoming).length > 0) {
      attributionState.lastTouch = { ...attributionState.lastTouch, ...incoming };
    }
    const attribution = lastTouchAttribution(attributionState);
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
      selection: {
        frame: body.frame,
        pack: body.pack,
        digitalBump: body.digitalBump,
        digitalOnly: body.digitalOnly,
      },
      attribution,
      attributionState,
      trackingContext,
    });
    return NextResponse.json(checkout);
  } catch (error) {
    return jsonError(error);
  }
}
