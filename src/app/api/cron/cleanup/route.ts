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
  const deliverySync = await syncDeliveredOrders(fetch, now);
  const result = await purgeExpiredCustomerFiles(now);
  return NextResponse.json({ ok: true, ...result, deliverySync });
}
