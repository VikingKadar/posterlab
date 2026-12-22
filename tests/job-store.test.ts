import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalFsJobStore, RedisJobStore, getJobStore, setJobStoreForTests, type JobStore } from "@/lib/job-store";
import type { PreviewJob } from "@/lib/types";
import type { RedisLike } from "@/server/redis";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

class MemoryRedisLike implements RedisLike {
  private readonly map = new Map<string, string>();
  private readonly sets = new Map<string, Set<string>>();
  async get<T>(key: string): Promise<T | null> {
    const raw = this.map.get(key);
    if (raw === undefined) return null;
    try { return JSON.parse(raw) as T; } catch { return raw as T; }
  }
  async set(key: string, value: unknown, opts?: { nx?: true; ex?: number }): Promise<unknown> {
    if (opts?.nx && this.map.has(key)) return null;
    this.map.set(key, typeof value === "string" ? value : JSON.stringify(value));
    return "OK";
  }
  async del(key: string): Promise<number> { return this.map.delete(key) ? 1 : 0; }
  async incr(key: string): Promise<number> { const n = Number(this.map.get(key) ?? 0) + 1; this.map.set(key, String(n)); return n; }
  async decr(key: string): Promise<number> { const n = Number(this.map.get(key) ?? 0) - 1; this.map.set(key, String(n)); return n; }
  async expire(): Promise<number> { return 1; }
  async sadd(key: string, ...members: string[]): Promise<number> {
    let set = this.sets.get(key); if (!set) { set = new Set(); this.sets.set(key, set); }
    let added = 0; for (const m of members) if (!set.has(m)) { set.add(m); added += 1; } return added;
  }
  async smembers(key: string): Promise<string[]> { return [...(this.sets.get(key) ?? [])]; }
  async srem(key: string, ...members: string[]): Promise<number> {
    const set = this.sets.get(key); if (!set) return 0; let removed = 0; for (const m of members) if (set.delete(m)) removed += 1; return removed;
  }
  async eval(): Promise<unknown> { return 0; }
}

function job(id: string, overrides: Partial<PreviewJob> = {}): PreviewJob {
  return {
    id,
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
    deleteAfter: "2026-12-24T00:00:00.000Z",
    sessionId: "a".repeat(32),
    styleId: "gallery",
    status: "ready",
    uploads: [],
    fulfillmentStatus: "idle",
    ...overrides,
  };
}

let dir: string | undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "job-store-"));
  vi.stubEnv("DATA_DIR", dir);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  setJobStoreForTests(null);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  setJobStoreForTests(null);
  if (dir) { await rm(dir, { recursive: true, force: true }); dir = undefined; }
});

describe("job store", () => {
  it("LocalFsJobStore round-trips jobs and resolves paid sessions", async () => {
    const store = new LocalFsJobStore();
    const a = job("1".repeat(32), { checkout: { mode: "stripe", sessionId: "cs_1", url: "u", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 } });
    await store.writeJob(a);
    expect((await store.readJob(a.id))?.id).toBe(a.id);
    expect((await store.findJobByCheckoutSession("cs_1"))?.id).toBe(a.id);
    expect(await store.listJobs()).toHaveLength(1);
    await store.deleteJob(a.id);
    expect(await store.readJob(a.id)).toBeNull();
  });

  it("RedisJobStore round-trips jobs and finds paid sessions via the index", async () => {
    const store: JobStore = new RedisJobStore(new MemoryRedisLike());
    const a = job("ab".repeat(16), {
      checkout: { mode: "stripe", sessionId: "cs_A", url: "u", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 },
      paidSessions: [{ sessionId: "cs_OLD", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900, paidAt: "2026-12-22T01:00:00.000Z" }],
    });
    await store.writeJob(a);
    expect((await store.readJob(a.id))?.id).toBe(a.id);
    expect((await store.findJobByCheckoutSession("cs_A"))?.id).toBe(a.id);
    expect((await store.findJobByCheckoutSession("cs_OLD"))?.id).toBe(a.id);
    expect(await store.listJobs()).toHaveLength(1);
    await store.deleteJob(a.id);
    expect(await store.readJob(a.id)).toBeNull();
    expect(await store.findJobByCheckoutSession("cs_OLD")).toBeNull();
  });

  it("getJobStore returns LocalFs by default and throws in production without Redis", () => {
    expect(getJobStore()).toBeInstanceOf(LocalFsJobStore);
    setJobStoreForTests(null);
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getJobStore()).toThrow(/UPSTASH_REDIS_REST_URL/);
    vi.stubEnv("NODE_ENV", "test");
  });
});
