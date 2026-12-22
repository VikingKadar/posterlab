import { Receiver } from "@upstash/qstash";
import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/env";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * QStash failureCallback target: a dead-lettered fulfilment job alerts Viking
 * instead of failing silently. Verify the signature, then log a structured error.
 */
export async function POST(request: Request) {
  const current = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const next = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!current || !next) {
    return NextResponse.json({ error: "QStash signing keys are not configured." }, { status: 503 });
  }

  const body = await request.text();
  const receiver = new Receiver({ currentSigningKey: current, nextSigningKey: next });
  try {
    await receiver.verify({
      signature: request.headers.get("upstash-signature") ?? "",
      body,
      url: `${publicOrigin()}/api/jobs/alert`,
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
