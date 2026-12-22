import { describe, expect, it } from "vitest";
import { refundPreview, reservePreview } from "@/server/preview-quota";
import type { RedisLike } from "@/server/redis";

class MockQuotaRedis implements RedisLike {
  sessionCount = 0;
  private readonly refunded = new Set<string>();

  async get<T>(): Promise<T | null> {
    return null;
  }
  async set(): Promise<unknown> {
    return "OK";
  }
  async del(): Promise<number> {
    return 0;
  }
  async incr(): Promise<number> {
    return 1;
  }
  async decr(): Promise<number> {
    return 0;
  }
  async expire(): Promise<number> {
    return 1;
  }
  async sadd(): Promise<number> {
    return 1;
  }
  async smembers(): Promise<string[]> {
    return [];
  }
  async srem(): Promise<number> {
    return 0;
  }
  async eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown> {
    if (script.includes('return "SESSION"')) {
      const limit = Number(args[0]);
      if (this.sessionCount >= limit) return "SESSION";
      this.sessionCount += 1;
      return "OK";
    }
    if (script.includes('redis.call("set", KEYS[3], "1"')) {
      if (this.refunded.has(keys[2]!)) return 0;
      this.refunded.add(keys[2]!);
      this.sessionCount = Math.max(0, this.sessionCount - 1);
      return 1;
    }
    return "OK";
  }
}

describe("preview quota wiring", () => {
  it("reservePreview enforces two previews and refundPreview refunds once", async () => {
    const redis = new MockQuotaRedis();
    const q = { sessionId: "s1", ip: "1.1.1.1", costMicroUsd: 130_000 };
    expect(await reservePreview(redis, q)).toBe("OK");
    expect(await reservePreview(redis, q)).toBe("OK");
    expect(await reservePreview(redis, q)).toBe("SESSION");
    expect(await refundPreview(redis, q, "p1")).toBe(true);
    expect(await refundPreview(redis, q, "p1")).toBe(false);
    expect(await reservePreview(redis, q)).toBe("OK"); // refunded back to 2 previews
  });
});
