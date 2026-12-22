/** Smallest Redis surface the server modules need. @upstash/redis satisfies it; tests use an in-memory fake. */
export interface RedisLike {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { nx?: true; ex?: number }): Promise<unknown>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  decr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  sadd(key: string, ...members: string[]): Promise<number>;
  smembers(key: string): Promise<string[]>;
  srem(key: string, ...members: string[]): Promise<number>;
  eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown>;
}

const UNLOCK = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

/** Cross-instance lock. The in-process Map in lib/jobs.ts does not protect separate Vercel instances. */
export async function withRedisLock<T>(redis: RedisLike, key: string, ttlSeconds: number, task: () => Promise<T>): Promise<T> {
  const token = `lock-${crypto.randomUUID()}`;
  const got = await redis.set(`lock:${key}`, token, { nx: true, ex: ttlSeconds });
  if (!got) throw new Error(`LOCK_BUSY:${key}`);
  try {
    return await task();
  } finally {
    await redis.eval(UNLOCK, [`lock:${key}`], [token]);
  }
}

/** withRedisLock with a short retry/backoff so concurrent serverless instances serialize instead of failing. */
export async function withRedisLockRetry<T>(
  redis: RedisLike,
  key: string,
  ttlSeconds: number,
  task: () => Promise<T>,
  retries = 20,
  backoffMs = 100,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await withRedisLock(redis, key, ttlSeconds, task);
    } catch (error) {
      if ((error as Error).message?.startsWith("LOCK_BUSY") && attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
      throw error;
    }
  }
}
