import { Redis } from "@upstash/redis";
import type { RedisLike } from "@/server/redis";

let singleton: RedisLike | null | undefined;

/** Shared Redis accessor for the durable job store, quota and fulfilment lock. */
export function getRedis(): RedisLike | null {
  if (singleton !== undefined) return singleton;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  singleton = url && token ? (Redis.fromEnv() as unknown as RedisLike) : null;
  return singleton;
}

export function setRedisForTests(redis: RedisLike | null): void {
  singleton = redis;
}
