import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cancelOrder } from "@/app/api/orders/cancel/route";
import { readJob, writeJob } from "@/lib/jobs";
import { LocalFsJobStore, setJobStoreForTests } from "@/lib/job-store";
import { setRedisForTests } from "@/lib/redis";
import type { PreviewJob } from "@/lib/types";

let dir: string | undefined;
const refund = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class Stripe { refunds = { create: refund }; },
}));

function cancel(sessionId = "cs_1") {
  return cancelOrder(new Request("http://x/api/orders/cancel", { method: "POST", body: JSON.stringify({ sessionId }) }));
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cancel-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T10:15:00Z"));
  vi.stubEnv("STRIPE_SECRET_KEY", "local-test-only");
  refund.mockReset().mockResolvedValue({ id: "refund_primary", status: "succeeded" });
  setRedisForTests(null);
  setJobStoreForTests(new LocalFsJobStore());
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setJobStoreForTests(null);
  if (dir) {
    await rm(dir, { recursive: true, force: true });
    dir = undefined;
  }
});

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
    paymentIntentId: "pi_primary",
    fulfillmentStatus: "generating",
    checkout: { mode: "stripe", sessionId: "cs_1", url: "u", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 },
    paidSessions: [{ sessionId: "cs_1", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900, paidAt: "2026-12-22T10:01:00.000Z" }],
    ...overrides,
  };
}

describe("POST /api/orders/cancel", () => {
  it("cancels before Artelo and requests a single refund for the primary payment", async () => {
    await writeJob(paidJob());
    const res = await cancel();
    expect(res.status).toBe(200);
    const job = (await readJob("ab".repeat(16)))!;
    expect(job.fulfillmentStatus).toBe("cancelled");
    expect(job.refundId).toBe("refund_primary");
    expect(refund).toHaveBeenCalledExactlyOnceWith({ payment_intent: "pi_primary" }, { idempotencyKey: "refund-cs_1" });
  });

  it("reserves mock refunds for explicit mock orders", async () => {
    const job = paidJob();
    job.checkout!.mode = "mock";
    await writeJob(job);
    expect((await cancel()).status).toBe(200);
    expect(refund).not.toHaveBeenCalled();
    expect((await readJob(job.id))?.refundId).toBe("refund_mock_cs_1");
  });

  it("refuses a Stripe cancellation without a configured key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const job = paidJob();
    await writeJob(job);
    expect((await cancel()).status).toBe(503);
    expect(refund).not.toHaveBeenCalled();
    expect(await readJob(job.id)).toEqual(job);
  });

  it("does not claim a failed refund succeeded", async () => {
    refund.mockResolvedValueOnce({ id: "failed_refund", status: "failed" });
    const job = paidJob();
    await writeJob(job);
    expect((await cancel()).status).toBe(502);
    expect(await readJob(job.id)).toEqual(job);
  });

  it("holds the print job across a refund timeout and reuses the same refund key", async () => {
    const job = paidJob();
    await writeJob(job);
    refund.mockRejectedValueOnce(new Error("network timeout"));
    expect((await cancel()).ok).toBe(false);
    expect((await readJob(job.id))?.refundRequestedAt).toBeTruthy();
    expect((await cancel()).status).toBe(200);
    expect(refund.mock.calls[0]).toEqual(refund.mock.calls[1]);
    expect((await readJob(job.id))?.refundRequestedAt).toBeUndefined();
  });

  it("blocks a refund if payment references disagree", async () => {
    const job = paidJob();
    job.paidSessions![0].paymentIntentId = "different-payment";
    await writeJob(job);
    expect((await cancel()).status).toBe(409);
    expect(refund).not.toHaveBeenCalled();
    expect(await readJob(job.id)).toEqual(job);
  });

  it("does not let payment B cancel A or see A's refund, even after cancellation", async () => {
    const job = paidJob({ needsReview: true });
    job.paidSessions!.push({ ...job.paidSessions![0], sessionId: "cs_2", paymentIntentId: "pi_review", needsReview: true });
    await writeJob(job);
    expect((await cancel("cs_2")).status).toBe(404);
    expect(refund).not.toHaveBeenCalled();
    expect(await readJob(job.id)).toEqual(job);
    expect((await cancel()).status).toBe(200);
    const response = await cancel("cs_2");
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("refund_primary");
    expect(refund).toHaveBeenCalledExactlyOnceWith({ payment_intent: "pi_primary" }, { idempotencyKey: "refund-cs_1" });
  });

  it("rechecks the session under the job lock", async () => {
    const store = new LocalFsJobStore();
    setJobStoreForTests(store);
    const job = paidJob();
    vi.spyOn(store, "findJobByCheckoutSession").mockResolvedValueOnce(paidJob());
    job.paidSessions![0].needsReview = true;
    await writeJob(job);
    expect((await cancel()).status).toBe(404);
    expect(refund).not.toHaveBeenCalled();
  });

  it.each(["2026-12-22T09:15:00Z", "2026-12-22T09:14:59Z", "2026-12-22T10:16:00Z", "invalid"])(
    "refuses cancellation outside the one-hour window or with an invalid time (%s)", async (paidAt) => {
      const job = paidJob({ paidAt });
      await writeJob(job);
      expect((await cancel()).status).toBe(409);
      expect(refund).not.toHaveBeenCalled();
      expect(await readJob(job.id)).toEqual(job);
    },
  );

  it("keeps digital-only support requests out of physical cancellation", async () => {
    const job = paidJob();
    job.checkout!.selection.digitalOnly = true;
    await writeJob(job);
    expect((await cancel()).status).toBe(409);
    expect(refund).not.toHaveBeenCalled();
  });

  it("is idempotent on simultaneous requests and retries after the deadline", async () => {
    await writeJob(paidJob({ paidAt: "2026-12-22T09:15:00.001Z" }));
    const results = await Promise.all([cancel(), cancel()]);
    expect(results.map((response) => response.status)).toEqual([200, 200]);
    vi.setSystemTime(new Date("2026-12-23T10:15:00Z"));
    expect((await cancel()).status).toBe(200);
    expect(refund).toHaveBeenCalledTimes(1);
    const job = (await readJob("ab".repeat(16)))!;
    expect(job.refundId).toBe("refund_primary");
  });

  it("refuses to cancel once Artelo has submitted", async () => {
    await writeJob(paidJob({ artelo: { mode: "mock", id: "a1", status: "Ignored", isTestOrder: true, orderId: "pl-x" }, fulfillmentStatus: "ordered" }));
    const res = await cancel();
    expect(res.status).toBe(409);
    expect(refund).not.toHaveBeenCalled();
  });
});
