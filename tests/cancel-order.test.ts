import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cancelOrder } from "@/app/api/orders/cancel/route";
import { readJob, writeJob } from "@/lib/jobs";
import { setJobStoreForTests } from "@/lib/job-store";
import type { PreviewJob } from "@/lib/types";

let dir: string | undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cancel-"));
  vi.stubEnv("DATA_DIR", dir);
  delete process.env.STRIPE_SECRET_KEY;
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
    fulfillmentStatus: "generating",
    checkout: { mode: "stripe", sessionId: "cs_1", url: "u", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 },
    paidSessions: [{ sessionId: "cs_1", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900, paidAt: "2026-12-22T10:01:00.000Z" }],
    ...overrides,
  };
}

describe("POST /api/orders/cancel", () => {
  it("cancels before Artelo and refunds once", async () => {
    await writeJob(paidJob());
    const res = await cancelOrder(new Request("http://x/api/orders/cancel", { method: "POST", body: JSON.stringify({ sessionId: "cs_1" }) }));
    expect(res.status).toBe(200);
    const job = (await readJob("ab".repeat(16)))!;
    expect(job.fulfillmentStatus).toBe("cancelled");
    expect(job.refundId).toBe("refund_mock_cs_1");
  });

  it("is idempotent on a second cancel (no second refund)", async () => {
    await writeJob(paidJob());
    await cancelOrder(new Request("http://x/api/orders/cancel", { method: "POST", body: JSON.stringify({ sessionId: "cs_1" }) }));
    const first = (await readJob("ab".repeat(16)))!.refundId;
    await cancelOrder(new Request("http://x/api/orders/cancel", { method: "POST", body: JSON.stringify({ sessionId: "cs_1" }) }));
    expect((await readJob("ab".repeat(16)))!.refundId).toBe(first);
  });

  it("refuses to cancel once Artelo has submitted", async () => {
    await writeJob(paidJob({ artelo: { mode: "mock", id: "a1", status: "Ignored", isTestOrder: true, orderId: "pl-x" }, fulfillmentStatus: "ordered" }));
    const res = await cancelOrder(new Request("http://x/api/orders/cancel", { method: "POST", body: JSON.stringify({ sessionId: "cs_1" }) }));
    expect(res.status).toBe(409);
  });
});
