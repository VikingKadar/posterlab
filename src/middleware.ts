import { NextResponse, type NextRequest } from "next/server";
import {
  FIRST_TOUCH_COOKIE,
  LAST_TOUCH_COOKIE,
  mergeTouches,
  parseTouch,
  serializeTouch,
  touchFromSearch,
} from "@/lib/attribution";

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const incoming = touchFromSearch(request.nextUrl.search, request.nextUrl.pathname);
  if (Object.keys(incoming).length === 0) return response;

  const first = parseTouch(request.cookies.get(FIRST_TOUCH_COOKIE)?.value);
  const last = parseTouch(request.cookies.get(LAST_TOUCH_COOKIE)?.value);
  const merged = mergeTouches(first, last, incoming);
  const secure = request.nextUrl.protocol === "https:";
  const cookie = {
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
    sameSite: "lax" as const,
    secure,
  };
  if (!request.cookies.get(FIRST_TOUCH_COOKIE) && Object.keys(merged.firstTouch).length > 0) {
    response.cookies.set(FIRST_TOUCH_COOKIE, serializeTouch(merged.firstTouch), cookie);
  }
  if (Object.keys(merged.lastTouch).length > 0) {
    response.cookies.set(LAST_TOUCH_COOKIE, serializeTouch(merged.lastTouch), cookie);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|api/).*)"],
};
