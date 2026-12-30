import { NextResponse, type NextRequest } from "next/server";
import { studioEnabled } from "@/lib/studio-mode";
import { allowAnalyticsScripts } from "@/lib/analytics-url";
import { cookieValue, globalOptOut, honorGpc } from "@/lib/privacy-store";

export async function middleware(request: NextRequest) {
  if (studioEnabled()) {
    // Keep campaign cookies and the regular storefront out of the studio.
    const path = request.nextUrl.pathname;
    if (path === "/studio" || path.startsWith("/studio/")) {
      const local = NextResponse.next();
      local.headers.set("X-Robots-Tag", "noindex, nofollow");
      local.headers.set("Referrer-Policy", "no-referrer");
      local.headers.set("Cache-Control", "private, no-store");
      return local;
    }
    return NextResponse.redirect(new URL("/studio", request.url));
  }
  const response = NextResponse.next();
  if (!allowAnalyticsScripts(request.url)) response.headers.set("Referrer-Policy", "no-referrer");
  // Style and offer are functional URL parameters, never campaign cookies.
  for (const name of ["pl_attr_first", "pl_attr_last", "pl_angle", "pl_style", "_fbp", "_fbc"]) {
    if (request.cookies.has(name)) response.cookies.delete(name);
  }
  if (globalOptOut(request.headers)) {
    await honorGpc(cookieValue(request.headers)).catch(() => undefined);
  }
  return response;
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|api/).*)"],
};
