import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as receipt } from "@/app/api/orders/route";
import { GET as digital } from "@/app/api/orders/digital/route";
import { GET as card } from "@/app/api/orders/gift-reveal/route";
import { POST as status } from "@/app/api/orders/status/route";
import { LocalFsJobStore, setJobStoreForTests } from "@/lib/job-store";
import { toPublicPreview } from "@/lib/jobs";
import { readDataFile } from "@/lib/storage";
import type { PreviewJob } from "@/lib/types";

vi.mock("@/lib/storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/storage")>(),
  readDataFile: vi.fn(async () => Buffer.from("test file")),
}));

const primary = "cs_primary";
const second = "cs_secondary";
const request = (sessionId: string) => new Request("http://x/api/orders?session_id=" + sessionId);
const payment = () => {
  const paidAt = new Date(Date.now() - 3_000).toISOString();
  const selection = { frame: "oak", pack: "two_pack", digitalBump: true } as const;
  const job: PreviewJob = {
    id: "ab".repeat(16), createdAt: paidAt, updatedAt: paidAt, deleteAfter: paidAt, paidAt,
    sessionId: "visitor", styleId: "gallery", status: "ready", uploads: [], fulfillmentStatus: "generating",
    checkout: { mode: "stripe", sessionId: primary, url: "private", eventId: "e", selection, amountCents: 16400 },
    paidSessions: [
      { sessionId: primary, selection, amountCents: 16400, paidAt },
      { sessionId: second, selection: { frame: "black", pack: "single", digitalBump: false, digitalOnly: true },
        amountCents: 2900, paidAt, needsReview: true },
    ],
    needsReview: true,
    print: { relativePath: "file.jpg", mimeType: "image/jpeg", bytes: 9 },
    giftReveal: { relativePath: "card.pdf", mimeType: "application/pdf", bytes: 9 },
    orderTracking: { purchaseEventId: "private-order-event" },
    expectedDelivery: "primary delivery",
    shipping: { name: "Test", email: "test@example.com", street1: "Test", city: "Test", zipcode: "01234", state: "NY", country: "US" },
  };
  return job;
};

let job: PreviewJob;
beforeEach(() => {
  job = payment();
  const store = new LocalFsJobStore();
  vi.spyOn(store, "readJob").mockResolvedValue(job);
  vi.spyOn(store, "writeJob").mockResolvedValue(undefined);
  // Deliberately return the same job for a stale Redis session index.
  vi.spyOn(store, "findJobByCheckoutSession").mockResolvedValue(job);
  vi.spyOn(store, "listJobs").mockResolvedValue([job]);
  setJobStoreForTests(store);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  setJobStoreForTests(null);
});

describe("order receipts and downloads", () => {
  it("allows the primary payment despite a second payment under review", async () => {
    const response = await receipt(request(primary));
    expect(await response.json()).toMatchObject({
      paid: true, needsReview: false, canCancel: true, checkoutSessionId: primary,
      giftRevealReady: true, digitalFileReady: true, orderSelection: job.checkout!.selection,
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect((await digital(request(primary))).status).toBe(200);
    expect((await card(request(primary))).status).toBe(200);
    expect(readDataFile).toHaveBeenCalledTimes(2);
  });

  it("shows a separate review notice, never A's receipt, preview link or files", async () => {
    const response = await receipt(request(second));
    expect(await response.json()).toEqual({
      paid: true, needsReview: true, canCancel: false, orderSelection: job.paidSessions![1].selection,
    });
    expect((await digital(request(second))).status).toBe(404);
    expect((await card(request(second))).status).toBe(404);
    expect(readDataFile).not.toHaveBeenCalled();
    expect(toPublicPreview(job)).toMatchObject({
      checkoutSessionId: null, purchaseEventId: null, giftRevealReady: false, digitalFileReady: false,
    });
  });

  it("rejects stale checkout index entries", async () => {
    for (const get of [receipt, digital, card]) expect((await get(request("cs_unpaid"))).status).toBe(404);
    expect(readDataFile).not.toHaveBeenCalled();
  });

  it("prevents downloads after cancellation even when files are present", async () => {
    job.cancelledAt = new Date().toISOString();
    job.fulfillmentStatus = "cancelled";
    expect(await (await receipt(request(primary))).json()).toMatchObject({
      fulfillmentStatus: "cancelled", canCancel: false, giftRevealReady: false, digitalFileReady: false,
    });
    expect((await digital(request(primary))).status).toBe(404);
    expect((await card(request(primary))).status).toBe(404);
    expect(readDataFile).not.toHaveBeenCalled();
  });

  it("allows file-only downloads without offering physical cancellation", async () => {
    job.checkout!.selection = job.paidSessions![0].selection = job.paidSessions![1].selection;
    expect(await (await receipt(request(primary))).json()).toMatchObject({ canCancel: false, digitalFileReady: true });
    expect((await digital(request(primary))).status).toBe(200);
  });

  it("denies digital downloads for a framed order that did not pay for the file", async () => {
    job.checkout!.selection.digitalBump = false;
    expect((await digital(request(primary))).status).toBe(403);
    expect(readDataFile).not.toHaveBeenCalled();
  });

  it("never reveals the private session reference in the public status lookup", async () => {
    const lookup = (email: string) => status(new Request("http://x/api/orders/status", {
      method: "POST", body: JSON.stringify({ orderId: "pl" + job.id, email }),
    }));
    expect((await lookup("other@example.com")).status).toBe(404);
    const response = await lookup("test@example.com");
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain(primary);
  });
});
