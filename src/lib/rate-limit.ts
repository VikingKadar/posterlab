import { AppError } from "@/lib/errors";

export interface RateLimitStore {
  increment(key: string, windowSeconds: number): Promise<number>;
}

type Bucket = { count: number; resetAt: number };

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly now: () => number = Date.now) {}

  async increment(key: string, windowSeconds: number): Promise<number> {
    const time = this.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= time) {
      this.buckets.set(key, { count: 1, resetAt: time + windowSeconds * 1000 });
      return 1;
    }
    existing.count += 1;
    return existing.count;
  }
}

/**
 * Upstash Redis REST: POST the command as a JSON array.
 * https://upstash.com/docs/redis/features/restapi
 * INCR, then EXPIRE on the first hit, matches the usual REST rate-limit pattern.
 */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async increment(key: string, windowSeconds: number): Promise<number> {
    const count = await this.command<number>(["INCR", key]);
    if (count === 1) {
      await this.command(["EXPIRE", key, windowSeconds]);
    }
    return count;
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
  singleton =
    url && token ? new UpstashRateLimitStore(url, token) : new MemoryRateLimitStore();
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
  const sessionMax = positiveInt(process.env.PREVIEW_RATE_LIMIT_SESSION, 3);
  const ipMax = positiveInt(process.env.PREVIEW_RATE_LIMIT_IP_DAILY, 10);
  return {
    sessionMax,
    sessionWindowSeconds: 60 * 60 * 24 * 30,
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
): Promise<void> {
  const sessionCount = await store.increment(
    `preview:session:${input.sessionId}`,
    limits.sessionWindowSeconds,
  );
  const ipCount = await store.increment(`preview:ip:${input.ip}`, limits.ipWindowSeconds);
  if (sessionCount > limits.sessionMax) {
    throw new AppError(
      `This browser can make ${limits.sessionMax} previews. Start a new session later, or come back tomorrow.`,
      429,
    );
  }
  if (ipCount > limits.ipMax) {
    throw new AppError(
      `Too many previews from this network today. The limit is ${limits.ipMax} a day.`,
      429,
    );
  }
}

export async function consumeGenerationBudget(
  store: RateLimitStore,
  cap: number,
  now = new Date(),
): Promise<void> {
  const key = `gemini:${now.toISOString().slice(0, 10)}`;
  const count = await store.increment(key, 60 * 60 * 48);
  if (count > cap) {
    throw new AppError("Daily image generation limit reached. Try again tomorrow.", 429);
  }
}
