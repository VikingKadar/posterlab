import { Client, Receiver } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/env";
import { createFulfillmentRunners } from "@/server/fulfillment-runners";
import { runFulfillment } from "@/server/fulfillment-steps";
import type { RedisLike } from "@/server/redis";

export const runtime = "nodejs";
export const maxDuration = 300;

const runners = createFulfillmentRunners();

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
      url: `${publicOrigin()}/api/jobs/fulfill`,
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = JSON.parse(body) as { checkoutSessionId: string; phase?: "prepare" | "artelo" };
  const phase = payload.phase ?? "prepare";

  try {
    const redis = Redis.fromEnv() as unknown as RedisLike;
    await runFulfillment(redis, payload.checkoutSessionId, runners, { phase });

    // After the prepare phase, schedule the Artelo step after the cancellation window.
    if (phase === "prepare") {
      const windowSeconds = Number(process.env.ARTELO_CANCEL_WINDOW_SECONDS ?? 3600);
      if (windowSeconds > 0) {
        const qstash = new Client({ token: process.env.QSTASH_TOKEN! });
        await qstash.publishJSON({
          url: `${publicOrigin()}/api/jobs/fulfill`,
          body: { checkoutSessionId: payload.checkoutSessionId, phase: "artelo" },
          deduplicationId: `artelo-${payload.checkoutSessionId}`,
          delay: windowSeconds,
          retries: 5,
          failureCallback: `${publicOrigin()}/api/jobs/alert`,
        });
      } else {
        // Tests and local runs can disable the window to run Artelo immediately.
        await runFulfillment(redis, payload.checkoutSessionId, runners, { phase: "artelo" });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[fulfill]", payload.checkoutSessionId, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}
