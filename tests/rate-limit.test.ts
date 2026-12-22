import { afterEach, describe, expect, it } from "vitest";
import {
  MemoryRateLimitStore,
  UpstashRateLimitStore,
  aiBudgetSpent,
  consumePreviewAttempt,
  previewLimits,
  reserveAiBudget,
} from "@/lib/rate-limit";

const originalSession = process.env.PREVIEW_RATE_LIMIT_SESSION;
const originalBudget = process.env.AI_DAILY_BUDGET_USD;
afterEach(() => {
  if (originalSession === undefined) delete process.env.PREVIEW_RATE_LIMIT_SESSION;
  else process.env.PREVIEW_RATE_LIMIT_SESSION = originalSession;
  if (originalBudget === undefined) delete process.env.AI_DAILY_BUDGET_USD;
  else process.env.AI_DAILY_BUDGET_USD = originalBudget;
});

describe("rate limits", () => {
  it("allows exactly 2 previews per session; config can never raise the locked limit", async () => {
    process.env.PREVIEW_RATE_LIMIT_SESSION = "99";
    expect(previewLimits().sessionMax).toBe(2);
    const store = new MemoryRateLimitStore();
    const limits = previewLimits();
    for (let count = 0; count < 2; count += 1) {
      await consumePreviewAttempt(store, { sessionId: "session-a", ip: "203.0.113.8" }, limits);
    }
    await expect(
      consumePreviewAttempt(store, { sessionId: "session-a", ip: "203.0.113.9" }, limits),
    ).rejects.toMatchObject({ code: "PREVIEW_LIMIT" });
  });

  it("limits one IP to 10 previews a day across sessions", async () => {
    const limits = previewLimits();
    const store = new MemoryRateLimitStore();
    for (let count = 0; count < 10; count += 1) {
      await consumePreviewAttempt(store, { sessionId: `session-${count}`, ip: "198.51.100.20" }, limits);
    }
    await expect(
      consumePreviewAttempt(store, { sessionId: "session-new", ip: "198.51.100.20" }, limits),
    ).rejects.toThrow(/network/);
  });

  it("resets a window after it expires", async () => {
    let now = 1_000;
    const store = new MemoryRateLimitStore(() => now);
    expect(await store.increment("preview:session:abc", 10)).toBe(1);
    expect(await store.increment("preview:session:abc", 10)).toBe(2);
    now += 10_001;
    expect(await store.increment("preview:session:abc", 10)).toBe(1);
  });

  it("reserves estimated USD spend atomically and rolls back at the $25 circuit breaker", async () => {
    const store = new MemoryRateLimitStore();
    const now = new Date("2026-12-21T00:00:00Z");
    await reserveAiBudget(store, 13, 25, now);
    expect(await aiBudgetSpent(store, now)).toBe(13);
    await expect(reserveAiBudget(store, 13, 25, now)).rejects.toMatchObject({
      code: "AI_BUDGET_EXCEEDED",
      status: 503,
    });
    // The failed reservation must not push the counter over the cap.
    expect(await aiBudgetSpent(store, now)).toBe(13);
    // A new UTC day gets a fresh budget key.
    expect(await aiBudgetSpent(store, new Date("2026-12-22T00:00:00Z"))).toBe(0);
  });

  it("uses Upstash INCR and EXPIRE on the first hit", async () => {
    const calls: unknown[] = [];
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      const command = JSON.parse(String(init?.body)) as string[];
      return new Response(JSON.stringify({ result: command[0] === "INCR" ? calls.length : 1 }), { status: 200 });
    }) as typeof fetch;
    const store = new UpstashRateLimitStore("https://example.upstash.io", "token", fetchImpl);
    const count = await store.increment("preview:ip:1", 86_400);
    expect(count).toBe(1);
    expect(calls).toEqual([
      ["INCR", "preview:ip:1"],
      ["EXPIRE", "preview:ip:1", 86_400],
    ]);
  });

  it("uses INCRBYFLOAT for USD budget reservations in Upstash", async () => {
    const calls: unknown[] = [];
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      const command = JSON.parse(String(init?.body)) as string[];
      calls.push(command);
      if (command[0] === "INCRBYFLOAT") return new Response(JSON.stringify({ result: "0.04" }), { status: 200 });
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }) as typeof fetch;
    const store = new UpstashRateLimitStore("https://example.upstash.io", "token", fetchImpl);
    expect(await store.addFloat("ai:usd:2026-12-21", 0.04, 172_800)).toBe(0.04);
    expect(calls).toEqual([
      ["INCRBYFLOAT", "ai:usd:2026-12-21", "0.04"],
      ["EXPIRE", "ai:usd:2026-12-21", 172_800],
    ]);
  });
});
