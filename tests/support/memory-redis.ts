import type { RedisLike } from "@/server/redis";

/** Minimal in-memory Redis for unit-testing the fulfillment checkpoint logic. */
export class MemoryRedisLike implements RedisLike {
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
