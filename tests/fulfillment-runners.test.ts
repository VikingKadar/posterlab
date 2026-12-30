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
  it("keeps payment B under review on replay while A can recover and print once", async () => {
    const job = paidJob({ paidAt: undefined, paidSessions: [], fulfillmentStatus: "idle",
      print: { relativePath: "prints/test.jpg", mimeType: "image/jpeg", bytes: 42 } });
    await writeJob(job);
    const base = {
      previewId: job.id,
      shipping,
      selection: { frame: "black", pack: "single", digitalBump: false } as const,
      amountCents: 9900,
      paidAt: "2026-12-22T10:01:00.000Z",
    };
    const a = { ...base, sessionId: "cs_A", paymentIntentId: "pi_A" };
    const b = {
      ...base,
      sessionId: "cs_B",
      paymentIntentId: "pi_B",
      amountCents: 14900,
      selection: { ...base.selection, pack: "two_pack" as const },
    };
    const queued: string[] = [];
    for (const payment of [a, b, b, a]) {
      const decision = await persistPaidSessionForDurableQueue(payment);
      expect(decision.ok).toBe(true);
      if (decision.enqueue) queued.push(payment.sessionId);
    }

    expect(queued).toEqual(["cs_A", "cs_A"]);
    const saved = (await readJob(job.id))!;
    expect(saved.paidSessions).toMatchObject([
      { sessionId: "cs_A", amountCents: 9900 },
      { sessionId: "cs_B", amountCents: 14900, needsReview: true, paymentIntentId: "pi_B" },
    ]);
    expect(saved.checkout?.sessionId).toBe("cs_A");
    expect(saved.paymentIntentId).toBe("pi_A");
    expect(saved.needsReview).toBe(true);

    const prints: number[] = [];
    const runners = createFulfillmentRunners({
      createArtelo: async (body) => {
        prints.push(...body.items.map((item) => item.quantity));
        return { mode: "mock", id: "sample", status: "Ignored", isTestOrder: true, orderId: body.orderId };
      },
    });
    for (const checkoutSessionId of queued) {
      await runners.artelo({ orderId: "pl-x", checkoutSessionId, previewId: job.id, paidAtUnix: 1, steps: {} }, async () => undefined);
    }
    expect(prints).toEqual([1]);
    expect((await readJob(job.id))?.paidSessions?.[1].needsReview).toBe(true);
  });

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
