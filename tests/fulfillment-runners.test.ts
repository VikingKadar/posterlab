import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readJob, writeJob } from "@/lib/jobs";
import { setJobStoreForTests } from "@/lib/job-store";
import { persistPaidSessionForDurableQueue } from "@/lib/stripe-checkout";
import type { PreviewJob, ShippingAddress } from "@/lib/types";
import { createFulfillmentRunners } from "@/server/fulfillment-runners";
import type { PaidOrder } from "@/server/fulfillment-steps";

let dir: string | undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "runners-"));
  vi.stubEnv("DATA_DIR", dir);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.ARTELO_API_KEY;
  setJobStoreForTests(null);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  setJobStoreForTests(null);
  if (dir) {
    await rm(dir, { recursive: true, force: true });
    dir = undefined;
  }
});

const shipping: ShippingAddress = {
  name: "Jane Doe",
  email: "a@b.co",
  street1: "100 Main St",
  city: "Miami",
  state: "FL",
  zipcode: "33101",
  country: "US",
};

function paidJob(overrides: Partial<PreviewJob> = {}): PreviewJob {
  return {
    id: "ab".repeat(16),
    createdAt: "2026-12-22T10:00:00.000Z",
    updatedAt: "2026-12-22T10:00:00.000Z",
    deleteAfter: "2026-12-25T10:00:00.000Z",
    sessionId: "a".repeat(32),
    styleId: "gallery",
    status: "ready",
    uploads: [],
    preview: { relativePath: "previews/x.jpg", mimeType: "image/jpeg", bytes: 10 },
    originalPreview: { relativePath: "originals/x.jpg", mimeType: "image/jpeg", bytes: 10 },
    paidAt: "2026-12-22T10:01:00.000Z",
    shipping,
    fulfillmentStatus: "generating",
    checkout: { mode: "stripe", sessionId: "cs_1", url: "u", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 },
    paidSessions: [{ sessionId: "cs_1", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900, paidAt: "2026-12-22T10:01:00.000Z" }],
    ...overrides,
  };
}

describe("fulfillment runners", () => {
  it("artelo skips a cancelled job even when order.cancelledAt is not set", async () => {
    let arteloCalls = 0;
    const job = paidJob({ cancelledAt: "2026-12-22T10:05:00.000Z" });
    const runners = createFulfillmentRunners({
      readJob: async () => job,
      writeJob: async () => undefined,
      createArtelo: async () => {
        arteloCalls += 1;
        return { mode: "mock", id: "x", status: "Ignored", isTestOrder: true, orderId: "pl-x" };
      },
    });
    const order: PaidOrder = { orderId: "pl-x", checkoutSessionId: "cs_1", previewId: job.id, paidAtUnix: 1, steps: {} };
    await runners.artelo(order, async () => undefined);
    expect(arteloCalls).toBe(0);
  });
});

describe("persistPaidSessionForDurableQueue", () => {
  it("re-enqueues a same-session Stripe retry and marks a second distinct session needsReview", async () => {
    const id = "ab".repeat(16);
    await writeJob(paidJob());

    const base = { previewId: id, shipping, selection: { frame: "black", pack: "single", digitalBump: false } as const, amountCents: 9900 };
    const first = await persistPaidSessionForDurableQueue({ ...base, sessionId: "cs_1", paidAt: "2026-12-22T10:01:00.000Z" });
    expect(first.ok).toBe(true);
    expect(first.enqueue).toBe(true);

    // Same session: Stripe retried after a transient recordPaidOrder/publish failure.
    const retry = await persistPaidSessionForDurableQueue({ ...base, sessionId: "cs_1", paidAt: "2026-12-22T10:01:30.000Z" });
    expect(retry.ok).toBe(true);
    expect(retry.enqueue).toBe(true);

    // Second distinct session: needsReview, never enqueued.
    const second = await persistPaidSessionForDurableQueue({ ...base, sessionId: "cs_2", paidAt: "2026-12-22T10:02:00.000Z" });
    expect(second.ok).toBe(true);
    expect(second.enqueue).toBe(false);
    const job = (await readJob(id))!;
    expect(job.needsReview).toBe(true);
    expect(job.paidSessions).toHaveLength(2);
  });
});
