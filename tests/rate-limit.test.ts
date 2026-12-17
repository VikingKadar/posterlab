import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import {
  MemoryRateLimitStore,
  UpstashRateLimitStore,
  consumeGenerationBudget,
  consumePreviewAttempt,
  previewLimits,
} from "@/lib/rate-limit";

describe("rate limits", () => {
  it("allows 3 previews per session and 10 per IP per day", async () => {
    const store = new MemoryRateLimitStore();
    const limits = previewLimits();
    for (let count = 0; count < 3; count += 1) {
      await consumePreviewAttempt(store, { sessionId: "session-a", ip: "203.0.113.8" }, limits);
    }
    await expect(
      consumePreviewAttempt(store, { sessionId: "session-a", ip: "203.0.113.9" }, limits),
    ).rejects.toBeInstanceOf(AppError);

    const otherSessions = new MemoryRateLimitStore();
    for (let count = 0; count < 10; count += 1) {
      await consumePreviewAttempt(
        otherSessions,
        { sessionId: `session-${count}`, ip: "198.51.100.20" },
        limits,
      );
    }
    await expect(
      consumePreviewAttempt(otherSessions, { sessionId: "session-new", ip: "198.51.100.20" }, limits),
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

  it("counts a daily generation budget", async () => {
    const store = new MemoryRateLimitStore();
    await consumeGenerationBudget(store, 1, new Date("2026-12-17T00:00:00Z"));
    await expect(consumeGenerationBudget(store, 1, new Date("2026-12-17T12:00:00Z"))).rejects.toThrow(
      /Daily image generation/,
    );
  });

  it("uses Upstash INCR and EXPIRE on the first hit", async () => {
    const calls: unknown[] = [];
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      const command = JSON.parse(String(init?.body)) as string[];
      return new Response(JSON.stringify({ result: command[0] === "INCR" ? calls.length : 1 }), {
        status: 200,
      });
    }) as typeof fetch;
    const store = new UpstashRateLimitStore("https://example.upstash.io", "token", fetchImpl);
    const count = await store.increment("preview:ip:1", 86_400);
    expect(count).toBe(1);
    expect(calls).toEqual([
      ["INCR", "preview:ip:1"],
      ["EXPIRE", "preview:ip:1", 86_400],
    ]);
  });
});
