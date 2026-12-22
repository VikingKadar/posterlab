import { describe, expect, it } from "vitest";
import { cancelPaidOrder, recordPaidOrder, runFulfillment, type StepName, type StepRunner } from "@/server/fulfillment-steps";
import type { RedisLike } from "@/server/redis";

/** Minimal in-memory Redis for unit-testing the fulfillment checkpoint logic. */
class MemoryRedisLike implements RedisLike {
  private readonly map = new Map<string, string>();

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
    // Cancelling again after submission is refused.
    expect(await cancelPaidOrder(redis, "cs_1")).toBe(true);
  });
});
