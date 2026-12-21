import { Receiver } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import { runFulfillment, type StepName, type StepRunner } from "@/server/fulfillment-steps";
import type { RedisLike } from "@/server/redis";

export const runtime = "nodejs";
export const maxDuration = 300;

// DeepSeek: move the bodies from lib/fulfillment.ts, lib/topaz.ts and lib/gift-reveal.ts into these four runners.
const todo = (name: string): StepRunner => async () => { throw new Error(`NOT_IMPLEMENTED:${name}`); };
const runners: Record<StepName, StepRunner> = {
  purchase_event: todo("purchase_event"), // buildPurchase + sendToMeta + PostHog order_completed
  gift_pdf: todo("gift_pdf"),
  upscale: todo("upscale"), // save topazProcessId before polling, so a retry does not pay for a second job
  artelo: todo("artelo"), // ArteloClient.createOnce with orderId = order.orderId
};

export async function POST(request: Request) {
  const body = await request.text();
  const receiver = new Receiver({ currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!, nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY! });
  try {
    await receiver.verify({ signature: request.headers.get("upstash-signature") ?? "", body, url: `${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/fulfill` });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  const { checkoutSessionId } = JSON.parse(body) as { checkoutSessionId: string };
  try {
    await runFulfillment(Redis.fromEnv() as unknown as RedisLike, checkoutSessionId, runners);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[fulfill]", checkoutSessionId, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}
