import Redis from "ioredis";
import type { RedisLike } from "@/server/redis";
export const raw = new Redis({ port: Number(process.env.TEST_REDIS_PORT ?? 6390), lazyConnect: true });
/** Same JSON behavior as @upstash/redis: objects are serialized, JSON-like strings are parsed on read. */
export const redis: RedisLike = {
  async get<T>(k: string) { const v = await raw.get(k); if (v === null) return null; try { return JSON.parse(v) as T; } catch { return v as T; } },
  async set(k, v, o) {
    const s = typeof v === "string" ? v : JSON.stringify(v);
    if (o?.nx && o.ex) return raw.set(k, s, "EX", o.ex, "NX");
    if (o?.nx) return raw.set(k, s, "NX");
    if (o?.ex) return raw.set(k, s, "EX", o.ex);
    return raw.set(k, s);
  },
  del: (k) => raw.del(k), incr: (k) => raw.incr(k), decr: (k) => raw.decr(k), expire: (k, s) => raw.expire(k, s),
  sadd: (k, ...m) => raw.sadd(k, ...m), smembers: (k) => raw.smembers(k), srem: (k, ...m) => raw.srem(k, ...m),
  eval: (script, keys, args) => raw.eval(script, keys.length, ...keys, ...args.map(String)),
};
