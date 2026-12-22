import { describe, expect, it } from "vitest";
import { POST as alertPost } from "@/app/api/jobs/alert/route";
import { cancelPaidOrder, recordPaidOrder, runFulfillment, type StepName, type StepRunner } from "@/server/fulfillment-steps";
import type { RedisLike } from "@/server/redis";

/** Minimal in-memory Redis for unit-testing the fulfillment checkpoint logic. */
class MemoryRedisLike implements RedisLike {
  private readonly map = new Map<string, string>();
  private readonly sets = new Map<string, Set<string>>();

  async get<T>(key: string): Promise<T | null> {
    const raw = this.map.get(key);
    if (raw === undefined) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as T;
    }
  }

  async set(key: string, value: unknown, opts?: { nx?: true; ex?: number }): Promise<unknown> {
    if (opts?.nx && this.map.has(key)) return null;
    this.map.set(key, typeof value === "string" ? value : JSON.stringify(value));
    return "OK";
  }

  async del(key: string): Promise<number> {
    return this.map.delete(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const next = Number(this.map.get(key) ?? 0) + 1;
    this.map.set(key, String(next));
    return next;
  }

  async decr(key: string): Promise<number> {
    const next = Number(this.map.get(key) ?? 0) - 1;
    this.map.set(key, String(next));
    return next;
  }

  async expire(): Promise<number> {
    return 1;
  }

  async sadd(key: string, ...members: string[]): Promise<number> {
    let set = this.sets.get(key);
    if (!set) {
      set = new Set<string>();
      this.sets.set(key, set);
    }
    let added = 0;
    for (const member of members) if (!set.has(member)) { set.add(member); added += 1; }
    return added;
  }

  async smembers(key: string): Promise<string[]> {
    return [...(this.sets.get(key) ?? [])];
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    const set = this.sets.get(key);
    if (!set) return 0;
    let removed = 0;
    for (const member of members) if (set.delete(member)) removed += 1;
    return removed;
  }

  async eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown> {
    // Only the cross-instance lock release script is used by this suite.
    if (script.includes('redis.call("del"')) {
      const current = this.map.get(keys[0]!);
      if (current !== undefined && current === args[0]) {
        this.map.delete(keys[0]!);
        return 1;
      }
      return 0;
    }
    throw new Error("unexpected eval script in memory redis");
  }
}

const order = { orderId: "PL-1", checkoutSessionId: "cs_1", previewId: "p", paidAtUnix: 1 };

function makeRunners(over: Partial<Record<StepName, StepRunner>> = {}) {
  const calls: string[] = [];
  const run = (name: StepName): StepRunner => async (o, save) => {
    calls.push(name);
    return over[name]?.(o, save);
  };
  const runners: Record<StepName, StepRunner> = {
    purchase_event: run("purchase_event"),
    gift_pdf: run("gift_pdf"),
    upscale: run("upscale"),
    artelo: run("artelo"),
  };
  return { calls, runners };
}

describe("fulfillment steps", () => {
  it("records a paid order once and resumes without repeating finished steps", async () => {
    const redis = new MemoryRedisLike();
    expect(await recordPaidOrder(redis, order)).toBe(true);
    expect(await recordPaidOrder(redis, order)).toBe(false);

    let down = true;
    const m = makeRunners({
      upscale: async (_o, save) => {
        await save({ topazProcessId: "t1" });
        if (down) throw new Error("TOPAZ");
      },
    });
    await expect(runFulfillment(redis, "cs_1", m.runners)).rejects.toThrow(/upscale:TOPAZ/);
    expect(m.calls).toEqual(["purchase_event", "gift_pdf", "upscale"]);
    down = false;
    const done = await runFulfillment(redis, "cs_1", m.runners);
    expect(m.calls).toEqual(["purchase_event", "gift_pdf", "upscale", "upscale", "artelo"]);
    expect(done.topazProcessId).toBe("t1");
    expect(done.steps.artelo).toBeTruthy();
  });

  it("two concurrent workers create one print order", async () => {
    const redis = new MemoryRedisLike();
    await recordPaidOrder(redis, order);
    const m = makeRunners({ artelo: async () => new Promise((resolve) => setTimeout(resolve, 50)) });
    const results = await Promise.allSettled([runFulfillment(redis, "cs_1", m.runners), runFulfillment(redis, "cs_1", m.runners)]);
    expect(m.calls.filter((c) => c === "artelo")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("never submits to Artelo after a cancellation within the window", async () => {
    const redis = new MemoryRedisLike();
    await recordPaidOrder(redis, order);
    expect(await cancelPaidOrder(redis, "cs_1")).toBe(true);
    const m = makeRunners();
    const done = await runFulfillment(redis, "cs_1", m.runners);
    expect(m.calls).toEqual(["purchase_event", "gift_pdf", "upscale"]);
    expect(done.steps.artelo).toBeUndefined();
  });

  it("cancelling during the prepare phase blocks, then prevents Artelo and refunds exactly once", async () => {
    const redis = new MemoryRedisLike();
    await recordPaidOrder(redis, order);
    let resolveUpscale!: () => void;
    const m = makeRunners({ upscale: () => new Promise<void>((resolve) => { resolveUpscale = resolve; }) });
    const prepare = runFulfillment(redis, "cs_1", m.runners, { phase: "prepare" });
    // The prepare phase holds the lock, so a cancel during upscale is refused (LOCK_BUSY).
    await expect(cancelPaidOrder(redis, "cs_1")).rejects.toThrow(/LOCK_BUSY/);
    resolveUpscale();
    await prepare;

    // After prepare releases the lock, cancel + refund once.
    let refunds = 0;
    expect(await cancelPaidOrder(redis, "cs_1", async () => { refunds += 1; return "re_1"; })).toBe(true);
    expect(refunds).toBe(1);
    // Idempotent: a second cancel never refunds twice.
    expect(await cancelPaidOrder(redis, "cs_1", async () => { refunds += 1; return "re_2"; })).toBe(true);
    expect(refunds).toBe(1);

    // The artelo phase re-reads cancelledAt under a fresh lock and never submits.
    const arteloCalls: string[] = [];
    const m2 = makeRunners({ artelo: async () => { arteloCalls.push("artelo"); } });
    const done = await runFulfillment(redis, "cs_1", m2.runners, { phase: "artelo" });
    expect(arteloCalls).toHaveLength(0);
    expect(done.cancelledAt).toBeTruthy();
    expect(done.refundId).toBe("re_1");
  });

  it("refuses to cancel once Artelo has already submitted", async () => {
    const redis = new MemoryRedisLike();
    await recordPaidOrder(redis, order);
    const m = makeRunners();
    await runFulfillment(redis, "cs_1", m.runners);
    expect(await cancelPaidOrder(redis, "cs_1")).toBe(false);
  });
});

describe("QStash alert route", () => {
  const originalCurrent = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const originalNext = process.env.QSTASH_NEXT_SIGNING_KEY;

  it("returns 503 without signing keys and 401 on an invalid signature", async () => {
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
    const res503 = await alertPost(new Request("http://x/api/jobs/alert", { method: "POST", body: "{}" }));
    expect(res503.status).toBe(503);

    process.env.QSTASH_CURRENT_SIGNING_KEY = "csig_current";
    process.env.QSTASH_NEXT_SIGNING_KEY = "csig_next";
    const res401 = await alertPost(
      new Request("http://x/api/jobs/alert", { method: "POST", body: "{}", headers: { "upstash-signature": "bad-signature" } }),
    );
    expect(res401.status).toBe(401);

    if (originalCurrent === undefined) delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    else process.env.QSTASH_CURRENT_SIGNING_KEY = originalCurrent;
    if (originalNext === undefined) delete process.env.QSTASH_NEXT_SIGNING_KEY;
    else process.env.QSTASH_NEXT_SIGNING_KEY = originalNext;
  });
});
