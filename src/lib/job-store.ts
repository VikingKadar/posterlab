import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { AppError } from "@/lib/errors";
import { dataDir, resolveDataPath } from "@/lib/storage";
import type { PreviewJob } from "@/lib/types";
import { isJobId } from "@/lib/ids";
import type { RedisLike } from "@/server/redis";

/**
 * Durable job-metadata store. LocalFsJobStore keeps the `.data/jobs` JSON files for
 * dev/test; RedisJobStore stores `job:<id>` plus a session index and a job-id set so
 * listJobs() and findJobByCheckoutSession() work on Vercel without a local filesystem.
 */

export interface JobStore {
  readJob(id: string): Promise<PreviewJob | null>;
  writeJob(job: PreviewJob): Promise<void>;
  listJobs(): Promise<PreviewJob[]>;
  deleteJob(id: string): Promise<void>;
  findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null>;
}

function jobPath(id: string): string {
  if (!isJobId(id)) throw new Error("Invalid preview id");
  return resolveDataPath(path.join("jobs", `${id}.json`));
}

export class LocalFsJobStore implements JobStore {
  async readJob(id: string): Promise<PreviewJob | null> {
    if (!isJobId(id)) return null;
    try {
      const raw = await readFile(jobPath(id), "utf8");
      return JSON.parse(raw) as PreviewJob;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async writeJob(job: PreviewJob): Promise<void> {
    const full = jobPath(job.id);
    await mkdir(path.dirname(full), { recursive: true });
    const temporary = `${full}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(job));
    await rename(temporary, full);
  }

  async listJobs(): Promise<PreviewJob[]> {
    const directory = path.join(dataDir(), "jobs");
    let names: string[];
    try {
      names = await readdir(directory);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const jobs: PreviewJob[] = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const job = await this.readJob(name.slice(0, -".json".length));
      if (job) jobs.push(job);
    }
    return jobs;
  }

  async deleteJob(id: string): Promise<void> {
    try {
      await unlink(jobPath(id));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  async findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null> {
    if (!sessionId || sessionId.length > 200) return null;
    for (const job of await this.listJobs()) {
      if (job.checkout?.sessionId === sessionId) return job;
      if (job.paidSessions?.some((paid) => paid.sessionId === sessionId)) return job;
    }
    return null;
  }
}

export class RedisJobStore implements JobStore {
  constructor(readonly redis: RedisLike) {}

  private jobKey(id: string) {
    return `job:${id}`;
  }
  private sessionKey(sessionId: string) {
    return `checkout_session:${sessionId}`;
  }
  private indexKey() {
    return "jobs:index";
  }

  async readJob(id: string): Promise<PreviewJob | null> {
    if (!isJobId(id)) return null;
    return this.redis.get<PreviewJob>(this.jobKey(id));
  }

  async writeJob(job: PreviewJob): Promise<void> {
    const prev = await this.readJob(job.id);
    await this.redis.set(this.jobKey(job.id), job);
    await this.redis.sadd(this.indexKey(), job.id);

    const newSessionIds = new Set<string>();
    if (job.checkout?.sessionId) newSessionIds.add(job.checkout.sessionId);
    for (const paid of job.paidSessions ?? []) newSessionIds.add(paid.sessionId);

    // Clean up any superseded session keys (e.g. an expired older open session).
    if (prev) {
      const prevSessionIds = new Set<string>();
      if (prev.checkout?.sessionId) prevSessionIds.add(prev.checkout.sessionId);
      for (const paid of prev.paidSessions ?? []) prevSessionIds.add(paid.sessionId);
      for (const sid of prevSessionIds) {
        if (!newSessionIds.has(sid)) await this.redis.del(this.sessionKey(sid));
      }
    }
    for (const sid of newSessionIds) {
      await this.redis.set(this.sessionKey(sid), job.id);
    }
  }

  async deleteJob(id: string): Promise<void> {
    const job = await this.readJob(id);
    if (job) {
      if (job.checkout?.sessionId) await this.redis.del(this.sessionKey(job.checkout.sessionId));
      for (const paid of job.paidSessions ?? []) {
        await this.redis.del(this.sessionKey(paid.sessionId));
      }
    }
    // Keep an interrupted metadata deletion discoverable by the next cleanup sweep.
    await this.redis.del(this.jobKey(id));
    await this.redis.srem(this.indexKey(), id);
  }

  async listJobs(): Promise<PreviewJob[]> {
    const ids = await this.redis.smembers(this.indexKey());
    const jobs: PreviewJob[] = [];
    for (const id of ids) {
      const job = await this.readJob(id);
      if (job) jobs.push(job);
    }
    return jobs;
  }

  async findJobByCheckoutSession(sessionId: string): Promise<PreviewJob | null> {
    if (!sessionId || sessionId.length > 200) return null;
    const jobId = await this.redis.get<string>(this.sessionKey(sessionId));
    if (!jobId) return null;
    return this.readJob(String(jobId));
  }
}

let singleton: JobStore | null = null;

export function getJobStore(): JobStore {
  if (singleton) return singleton;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    singleton = new RedisJobStore(Redis.fromEnv() as unknown as RedisLike);
  } else {
    if (process.env.NODE_ENV === "production") {
      throw new AppError("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set in production.", 500);
    }
    singleton = new LocalFsJobStore();
  }
  return singleton;
}

export function setJobStoreForTests(store: JobStore | null): void {
  singleton = store;
}
