import { NextResponse } from "next/server";
import { syncDeliveredOrders } from "@/lib/delivery-sync";
import { purgeExpiredCustomerFiles } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily Vercel Cron target. Requires Authorization: Bearer <CRON_SECRET>. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  const auth = request.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const now = new Date();
  // An unavailable delivery provider must not block removal of already-expired files.
  const [cleanup, sync] = await Promise.allSettled([
    purgeExpiredCustomerFiles(now),
    syncDeliveredOrders(fetch, now),
  ]);
  const result = cleanup.status === "fulfilled" ? cleanup.value : { cleanupUnavailable: true };
  const deliverySync = sync.status === "fulfilled" ? sync.value : { unavailable: true };
  const ok = cleanup.status === "fulfilled" && !cleanup.value.failedJobs && !cleanup.value.heldJobs &&
    sync.status === "fulfilled" && sync.value.errors === 0;
  return NextResponse.json({ ok, ...result, deliverySync }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "private, no-store" },
  });
}
