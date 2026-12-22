import { Receiver } from "@upstash/qstash";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * QStash failureCallback target: a dead-lettered fulfilment job alerts Viking
 * instead of failing silently. Verify the signature, then log a structured error.
 */
export async function POST(request: Request) {
  const body = await request.text();
  const receiver = new Receiver({
    currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
  });
  try {
    await receiver.verify({
      signature: request.headers.get("upstash-signature") ?? "",
      body,
      url: `${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/alert`,
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const payload = JSON.parse(body) as Record<string, unknown>;
    console.error("[fulfill-alert] QStash dead letter", JSON.stringify(payload));
  } catch {
    console.error("[fulfill-alert] QStash dead letter (unparseable body)", body.slice(0, 4000));
  }
  return NextResponse.json({ received: true });
}
