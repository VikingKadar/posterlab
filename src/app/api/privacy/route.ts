import { NextResponse } from "next/server";
import { CHOICE_COOKIE, DECLINED, TTL, cookieValue, globalOptOut, requestGrant, sameOrigin, saveChoice } from "@/lib/privacy-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie, Sec-GPC, X-PL-GPC" };
const fail = (status: number) => NextResponse.json({ error: "Could not update privacy choices." }, { status, headers });

export async function GET(request: Request) {
  const grant = await requestGrant(request.headers);
  const gpc = globalOptOut(request.headers);
  return NextResponse.json({
    enabled: process.env.OPTIONAL_MEASUREMENT_ENABLED === "true",
    decided: Boolean(grant) || cookieValue(request.headers) === DECLINED,
    analytics: Boolean(grant?.analytics), ads: !gpc && Boolean(grant?.ads), gpc,
  }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415);
  const input = await request.json().catch(() => null);
  if (typeof input?.analytics !== "boolean" || typeof input?.ads !== "boolean") return fail(400);
  const gpc = globalOptOut(request.headers);
  const choices = { analytics: input.analytics, ads: !gpc && input.ads };
  try {
    const token = await saveChoice(cookieValue(request.headers), choices);
    const response = NextResponse.json({ ...choices, gpc, decided: true, enabled: process.env.OPTIONAL_MEASUREMENT_ENABLED === "true" }, { headers });
    response.cookies.set(CHOICE_COOKIE, token, {
      path: "/", httpOnly: true, secure: new URL(request.url).protocol === "https:", sameSite: "lax", maxAge: TTL,
    });
    return response;
  } catch {
    return fail(503);
  }
}
