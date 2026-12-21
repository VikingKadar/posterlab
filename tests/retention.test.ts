import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { unpurchasedRetentionHours } from "@/lib/env";
import { purgeExpiredCustomerFiles, readJob, writeJob } from "@/lib/jobs";
import type { PreviewJob } from "@/lib/types";

let directory: string | undefined;
const originalDataDir = process.env.DATA_DIR;
const originalHours = process.env.UNPURCHASED_RETENTION_HOURS;

afterEach(async () => {
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
  if (originalHours === undefined) delete process.env.UNPURCHASED_RETENTION_HOURS;
  else process.env.UNPURCHASED_RETENTION_HOURS = originalHours;
  if (directory) {
    await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});

async function tempDir(): Promise<string> {
  directory = await mkdtemp(path.join(tmpdir(), "posterlab-retention-"));
  process.env.DATA_DIR = directory;
  return directory;
}

function job(overrides: Partial<PreviewJob> & { id: string }): PreviewJob {
  return {
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    deleteAfter: "2026-12-03T00:00:00.000Z",
    sessionId: "a".repeat(32),
    styleId: "gallery",
    status: "ready",
    uploads: [],
    fulfillmentStatus: "idle",
    ...overrides,
    id: overrides.id,
  };
}

describe("retention rules", () => {
  it("keeps the unpurchased window inside 24–72h and defaults to 48h", () => {
    delete process.env.UNPURCHASED_RETENTION_HOURS;
    expect(unpurchasedRetentionHours()).toBe(48);
    process.env.UNPURCHASED_RETENTION_HOURS = "5";
    expect(unpurchasedRetentionHours()).toBe(48);
    process.env.UNPURCHASED_RETENTION_HOURS = "72";
    expect(unpurchasedRetentionHours()).toBe(72);
    process.env.UNPURCHASED_RETENTION_HOURS = "200";
    expect(unpurchasedRetentionHours()).toBe(72);
  });

  it("deletes an unpurchased job only after its deadline", async () => {
    await tempDir();
    const unpaid = job({ id: "1".repeat(32) });
    await writeJob(unpaid);
    expect(await purgeExpiredCustomerFiles(new Date("2026-12-02T23:59:00.000Z"))).toEqual({ jobs: 0, files: 0 });
    expect(await readJob(unpaid.id)).not.toBeNull();
    expect(await purgeExpiredCustomerFiles(new Date("2026-12-03T00:00:01.000Z"))).toEqual({ jobs: 1, files: 0 });
    expect(await readJob(unpaid.id)).toBeNull();
  });

  it("keeps a paid order past 48h and deletes it 30 days after delivery is recorded", async () => {
    await tempDir();
    const paid = job({
      id: "2".repeat(32),
      paidAt: "2026-12-01T01:00:00.000Z",
      // Stale unpaid deadline must be ignored once paid.
      deleteAfter: "2026-12-02T00:00:00.000Z",
    });
    await writeJob(paid);
    expect(await purgeExpiredCustomerFiles(new Date("2027-01-10T00:00:00.000Z"))).toEqual({ jobs: 0, files: 0 });
    expect(await readJob(paid.id)).not.toBeNull();

    paid.deliveredAt = "2027-01-10T00:00:00.000Z";
    await writeJob(paid);
    const before30d = new Date("2027-02-08T23:59:00.000Z");
    expect(await purgeExpiredCustomerFiles(before30d)).toEqual({ jobs: 0, files: 0 });
    const after30d = new Date("2027-02-09T00:00:01.000Z");
    expect(await purgeExpiredCustomerFiles(after30d)).toEqual({ jobs: 1, files: 0 });
    expect(await readJob(paid.id)).toBeNull();
  });
});
