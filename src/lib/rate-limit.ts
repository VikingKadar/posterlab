import { AppError } from "@/lib/errors";
import { PRODUCT } from "@/lib/product";

export interface RateLimitStore {
  increment(key: string, windowSeconds: number): Promise<number>;
  addFloat(key: string, amount: number, windowSeconds: number): Promise<number>;
  decrement(key: string, windowSeconds: number): Promise<number>;
}

type Bucket = { count: number; resetAt: number };

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly now: () => number = Date.now) {}

  async increment(key: string, windowSeconds: number): Promise<number> {
    return this.addFloat(key, 1, windowSeconds);
  }

  async addFloat(key: string, amount: number, windowSeconds: number): Promise<number> {
    const time = this.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= time) {
      this.buckets.set(key, { count: amount, resetAt: time + windowSeconds * 1000 });
      return amount;
    }
    existing.count += amount;
    return existing.count;
  }

  async decrement(key: string, _windowSeconds: number): Promise<number> {
    const time = this.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= time) {
      this.buckets.set(key, { count: 0, resetAt: time + _windowSeconds * 1000 });
      return 0;
    }
    existing.count = Math.max(0, existing.count - 1);
    return existing.count;
  }

  /** Test/debug helper. */
  peek(key: string): number {
    const bucket = this.buckets.get(key);
    return bucket ? bucket.count : 0;
  }
}

/**
 * Upstash Redis REST: POST the command as a JSON array.
 * https://upstash.com/docs/redis/features/restapi
 */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async increment(key: string, windowSeconds: number): Promise<number> {
    const count = await this.command<number>(["INCR", key]);
    if (count === 1) await this.command(["EXPIRE", key, windowSeconds]);
    return count;
  }

  async addFloat(key: string, amount: number, windowSeconds: number): Promise<number> {
    if (amount === 0) return Number(await this.command<string>(["GET", key])) || 0;
    const raw = await this.command<string | number>(["INCRBYFLOAT", key, String(amount)]);
    const total = Number(raw);
    if (!Number.isFinite(total)) throw new AppError("Preview limits are temporarily unavailable.", 503);
    // First write for this key sets the TTL. A negative refund never extends it.
    if (amount > 0 && Math.abs(total - amount) < 1e-9) {
      await this.command(["EXPIRE", key, windowSeconds]);
    }
    return total;
  }

  async decrement(key: string, _windowSeconds: number): Promise<number> {
    const raw = await this.command<string | number>(["DECR", key]);
    const total = Number(raw);
    if (!Number.isFinite(total)) throw new AppError("Preview limits are temporarily unavailable.", 503);
    if (total < 0) {
      await this.command(["SET", key, "0"]);
      return 0;
    }
    return total;
  }

  private async command<T>(command: (string | number)[]): Promise<T> {
    const response = await this.fetchImpl(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    });
    if (!response.ok) {
      throw new AppError("Preview limits are temporarily unavailable.", 503);
    }
    const payload = (await response.json()) as { result?: T; error?: string };
    if (payload.error || payload.result === undefined) {
      throw new AppError("Preview limits are temporarily unavailable.", 503);
    }
    return payload.result;
  }
}

let singleton: RateLimitStore | null = null;

export function getRateLimitStore(): RateLimitStore {
  if (singleton) return singleton;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  singleton = url && token ? new UpstashRateLimitStore(url, token) : new MemoryRateLimitStore();
  return singleton;
}

export function setRateLimitStoreForTests(store: RateLimitStore | null): void {
  singleton = store;
}

export type PreviewLimits = {
  sessionMax: number;
  sessionWindowSeconds: number;
  ipMax: number;
  ipWindowSeconds: number;
};

export function previewLimits(): PreviewLimits {
  const configured = positiveInt(process.env.PREVIEW_RATE_LIMIT_SESSION, PRODUCT.previewsPerVisitor);
  // The locked rule is max two free previews per visitor; configuration may tighten, never raise.
  const sessionMax = Math.min(PRODUCT.previewsPerVisitor, configured);
  const ipMax = positiveInt(process.env.PREVIEW_RATE_LIMIT_IP_DAILY, 10);
  return {
    sessionMax,
    sessionWindowSeconds: 60 * 60 * 24,
    ipMax,
    ipWindowSeconds: 60 * 60 * 24,
  };
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}

export async function consumePreviewAttempt(
  store: RateLimitStore,
  input: { sessionId: string; ip: string },
  limits: PreviewLimits = previewLimits(),
): Promise<{ sessionCount: number; ipCount: number }> {
  const sessionCount = await store.increment(
    `preview:session:${input.sessionId}`,
    limits.sessionWindowSeconds,
  );
  if (sessionCount > limits.sessionMax) {
    throw new AppError(
      `That's both free previews. Pick your favorite and make it real.`,
      429,
      "PREVIEW_LIMIT",
    );
  }
  const ipCount = await store.increment(`preview:ip:${input.ip}`, limits.ipWindowSeconds);
  if (ipCount > limits.ipMax) {
    throw new AppError(
      `Too many previews from this network today. The limit is ${limits.ipMax} a day.`,
      429,
      "PREVIEW_NETWORK_LIMIT",
    );
  }
  return { sessionCount, ipCount };
}

/**
 * Returns a failed preview attempt to the visitor's 2-free-preview allowance.
 * The daily AI budget is deliberately NOT refunded: Google may bill a call
 * that timed out or failed on our side. Idempotent under repeated failures.
 */
export async function refundPreviewAttempt(
  store: RateLimitStore,
  input: { sessionId: string; ip: string },
  limits: PreviewLimits = previewLimits(),
): Promise<void> {
  await store.decrement(`preview:session:${input.sessionId}`, limits.sessionWindowSeconds);
  await store.decrement(`preview:ip:${input.ip}`, limits.ipWindowSeconds);
}

export function aiBudgetKey(now = new Date()): string {
  return `ai:usd:${now.toISOString().slice(0, 10)}`;
}

/**
 * Hard daily AI circuit breaker. Atomically reserves the estimated USD cost first.
 * If the reservation would cross the cap, the reservation is rolled back and the
 * caller gets a clean AI_BUDGET_EXCEEDED error.
 */
export async function reserveAiBudget(
  store: RateLimitStore,
  costUsd: number,
  capUsd: number,
  now = new Date(),
): Promise<number> {
  if (costUsd <= 0) return 0;
  const key = aiBudgetKey(now);
  const spent = await store.addFloat(key, costUsd, 60 * 60 * 48);
  if (spent > capUsd + 1e-9) {
    await store.addFloat(key, -costUsd, 60 * 60 * 48);
    throw new AppError("High demand right now, leave your email.", 503, "AI_BUDGET_EXCEEDED");
  }
  return spent;
}

export async function releaseAiBudget(
  store: RateLimitStore,
  costUsd: number,
  now = new Date(),
): Promise<void> {
  if (costUsd > 0) await store.addFloat(aiBudgetKey(now), -costUsd, 60 * 60 * 48);
}

export async function aiBudgetSpent(store: RateLimitStore, now = new Date()): Promise<number> {
  return store.addFloat(aiBudgetKey(now), 0, 60 * 60 * 48);
}
