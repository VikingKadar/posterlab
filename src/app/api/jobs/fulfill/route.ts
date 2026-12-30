import { Client, Receiver } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import { readJob, isPrimaryPayment } from "@/lib/jobs";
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

  let payload: { checkoutSessionId?: string; phase?: string };
  try { payload = JSON.parse(body); }
  catch { return NextResponse.json({ error: "Invalid payload" }, { status: 400 }); }
  const id = payload?.checkoutSessionId;
  const phase = payload?.phase === undefined ? "prepare" : payload.phase;
  if (!id || typeof id !== "string" || id.length > 200 || (phase !== "prepare" && phase !== "artelo")) {
    return NextResponse.json({ error: "Invalid fulfillment job" }, { status: 400 });
  }

  try {
    const redis = Redis.fromEnv() as unknown as RedisLike;
    const order = await runFulfillment(redis, id, runners, { phase });

    if (phase === "prepare" && !order.cancelledAt && !order.steps.artelo) {
      const job = await readJob(order.previewId);
      if (!job) throw new Error("JOB_NOT_FOUND");
      if (job.refundRequestedAt) throw new Error("REFUND_RECONCILIATION_REQUIRED");
      if (isPrimaryPayment(job, id) && !job.checkout!.selection.digitalOnly &&
          !job.cancelledAt && job.fulfillmentStatus !== "cancelled" && !job.artelo) {
        const deadline = Date.parse(job.paidAt!) + 3_600_000;
        if (!Number.isFinite(deadline)) throw new Error("INVALID_PAID_AT");
        const qstash = new Client({ token: process.env.QSTASH_TOKEN! });
        await qstash.publishJSON({
          url: `${publicOrigin()}/api/jobs/fulfill`,
          body: { checkoutSessionId: id, phase: "artelo" },
          deduplicationId: `artelo-${id}`,
          delay: Math.max(1, Math.ceil((deadline - Date.now()) / 1000)),
          retries: 5,
          failureCallback: `${publicOrigin()}/api/jobs/alert`,
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[fulfill]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}
