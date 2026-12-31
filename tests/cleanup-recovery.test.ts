import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as cleanup } from "@/app/api/cron/cleanup/route";
import { GET as download } from "@/app/api/orders/digital/route";
import { GET as gift } from "@/app/api/orders/gift-reveal/route";
import { setJobStoreForTests, type JobStore } from "@/lib/job-store";
import { purgeExpiredCustomerFiles, removeProcessedUploads, toPublicPreview } from "@/lib/jobs";
import { InMemoryObjectStorage, setObjectStorageForTests } from "@/lib/object-storage";
import type { PreviewJob } from "@/lib/types";

const createdAt = "2026-01-01T10:00:00.000Z";
const deadline = "2026-01-04T10:00:00.000Z";
const paidAt = "2026-01-01T11:00:00.000Z";
const sessionId = "cs_fixture";
const selection = { frame: "black", pack: "single", digitalBump: false, digitalOnly: true } as const;
const file = (relativePath: string) => ({ relativePath, bytes: 4, mimeType: "image/jpeg" });
const request = (init?: RequestInit) => new Request("https://example.invalid/?session_id=" + sessionId, init);

function fixture(fields: Partial<PreviewJob> = {}): PreviewJob {
  return {
    id: "a".repeat(32), sessionId: "visitor", createdAt, updatedAt: createdAt, deleteAfter: deadline,
    styleId: "gallery", status: "ready", fulfillmentStatus: "idle",
    uploads: [file("upload")], originalPreview: file("original"), preview: file("preview"),
    print: file("print"), giftReveal: file("gift"), ...fields,
  };
}

function purchase(fields: Partial<PreviewJob> = {}) {
  return fixture({
    paidAt, fulfillmentStatus: "ordered",
    checkout: { mode: "mock", sessionId, eventId: "unused", selection, amountCents: 2900, url: "unused" },
    ...fields,
  });
}

let files: InMemoryObjectStorage;
let store: JobStore;
let records: Map<string, PreviewJob>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(deadline));
  vi.stubEnv("UNPURCHASED_RETENTION_HOURS", "72");
  vi.stubEnv("PURCHASED_RETENTION_DAYS", "30");
  vi.stubEnv("CRON_SECRET", "fixture");
  vi.stubEnv("ARTELO_API_KEY", undefined);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network disabled")));
  records = new Map();
  store = {
    readJob: async (id) => structuredClone(records.get(id) ?? null),
    listJobs: async () => structuredClone([...records.values()]),
    writeJob: async (job) => { records.set(job.id, structuredClone(job)); },
    deleteJob: async (id) => { records.delete(id); },
    findJobByCheckoutSession: async (id) =>
      structuredClone([...records.values()].find((job) => job.checkout?.sessionId === id) ?? null),
  };
  setJobStoreForTests(store);
  files = new InMemoryObjectStorage();
  setObjectStorageForTests(files);
  for (const key of ["upload", "original", "preview", "print", "gift"]) await files.putPrivate(key, Buffer.from("data"));
});

afterEach(() => {
  setJobStoreForTests(null);
  setObjectStorageForTests(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("file cleanup recovery", () => {
  it("only retries failed paths, handles duplicates and missing files, and finishes unrelated jobs", async () => {
    const job = fixture({ uploads: [file("upload"), file("upload"), file("already-missing")] });
    await store.writeJob(job);
    await store.writeJob(fixture({ id: "b".repeat(32), uploads: [], preview: undefined, print: undefined,
      originalPreview: undefined, giftReveal: undefined }));
    const actual = files.deletePrivate.bind(files);
    const remove = vi.spyOn(files, "deletePrivate").mockImplementation(async (key) => {
      if (key === "original") throw new Error("storage unavailable");
      return actual(key);
    });
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 4, failedJobs: 1, failedFiles: 1 });
    expect(remove).toHaveBeenCalledTimes(6);
    const saved = await store.readJob(job.id);
    expect(saved?.originalPreview).toEqual(file("original"));
    expect(saved?.uploads).toEqual([]);
    expect(saved?.print).toBeUndefined();
    for (const key of ["upload", "preview", "gift", "print"]) expect(await files.getPrivate(key)).toBeNull();
    expect(await files.getPrivate("original")).not.toBeNull();
    remove.mockClear().mockImplementation(actual);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 1 });
    expect(remove.mock.calls).toEqual([["original"]]);
    expect(await files.getPrivate("original")).toBeNull();
    expect(records.size).toBe(0);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 0 });
  });

  it("retains a timed-out delete until a retry confirms absence", async () => {
    const job = fixture();
    await store.writeJob(job);
    const actual = files.deletePrivate.bind(files);
    vi.spyOn(files, "deletePrivate").mockImplementationOnce(async (key) => {
      await actual(key);
      throw new Error("timeout after delete");
    });
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 4, failedFiles: 1, failedJobs: 1 });
    expect((await store.readJob(job.id))?.uploads).toEqual(job.uploads);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 0 });
  });

  it("retries metadata deletion without deleting the same bytes twice", async () => {
    await store.writeJob(fixture());
    vi.spyOn(store, "deleteJob").mockRejectedValueOnce(new Error("offline"));
    const remove = vi.spyOn(files, "deletePrivate");
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 5, failedJobs: 1 });
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 0 });
    expect(remove).toHaveBeenCalledTimes(5);
  });

  it("does not interpret an unexpected storage response as an acknowledged delete", async () => {
    const job = fixture();
    await store.writeJob(job);
    vi.spyOn(files, "deletePrivate").mockResolvedValueOnce(undefined as never);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 4, failedFiles: 1, failedJobs: 1 });
    expect((await store.readJob(job.id))?.uploads).toEqual(job.uploads);
    expect(await files.getPrivate("upload")).not.toBeNull();
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 1 });
  });

  it("uses the earlier configured cutoff and serializes overlapping sweeps", async () => {
    await store.writeJob(fixture({ deleteAfter: "2030-01-01T00:00:00Z" }));
    const sweep = () => purgeExpiredCustomerFiles();
    const results = await Promise.all([sweep(), sweep()]);
    expect(results).toContainEqual({ jobs: 1, files: 5 });
    expect(results).toContainEqual({ jobs: 0, files: 0 });
  });

  it("does not purge after a payment arrived between listing and locking", async () => {
    await store.writeJob(purchase());
    vi.spyOn(store, "listJobs").mockResolvedValueOnce([fixture()]);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 0 });
    expect(await files.getPrivate("print")).not.toBeNull();
  });

  it.each([
    fixture({ status: "processing" }),
    fixture({ paidSessions: [{ sessionId, selection, paidAt, amountCents: 2900 }] }),
    purchase({ deliveredAt: "invalid" }),
    purchase({ deliveredAt: deadline, needsReview: true }),
    purchase({ deliveredAt: deadline, refundRequestedAt: deadline }),
  ])("holds overdue items with active work, invalid dates or payment issues %#", async (job) => {
    await store.writeJob(job);
    expect(await purgeExpiredCustomerFiles(new Date("2026-05-01"))).toEqual({ jobs: 0, files: 0, heldJobs: 1 });
    expect(await store.readJob(job.id)).toEqual(job);
  });

  it("retries a failed raw upload removal before the preview expires without removing the portrait", async () => {
    vi.setSystemTime(new Date(createdAt));
    const job = fixture({ previewCompletedAt: createdAt });
    await store.writeJob(job);
    vi.spyOn(files, "deletePrivate").mockRejectedValueOnce(new Error("private-path"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await removeProcessedUploads(job);
    expect(JSON.stringify(log.mock.calls)).not.toContain("private-path");
    expect((await store.readJob(job.id))?.uploads).toEqual([file("upload")]);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 1 });
    expect(await files.getPrivate("upload")).toBeNull();
    for (const key of ["original", "preview", "gift", "print"]) expect(await files.getPrivate(key)).not.toBeNull();
  });
});

describe("digital delivery and cleanup cron", () => {
  it("uses only the first authorized JPG GET for a file-only purchase, never a PDF, HEAD, prefetch or failure", async () => {
    const job = purchase();
    await store.writeJob(job);
    expect((await gift(request())).status).toBe(200);
    expect((await download(request({ method: "HEAD" }))).status).toBe(200);
    expect((await download(request({ headers: { "sec-purpose": "prefetch" } }))).status).toBe(200);
    vi.spyOn(files, "getPrivate").mockRejectedValueOnce(new Error("private-path"));
    expect((await download(request())).status).toBe(503);
    expect((await store.readJob(job.id))?.deliveredAt).toBeUndefined();
    vi.setSystemTime(new Date("2026-03-01T10:00:00Z"));
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 0, awaitingDigitalDelivery: 1 });
    const first = new Date().toISOString();
    const [a, b] = await Promise.all([download(request()), download(request())]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await store.readJob(job.id))?.deliveredAt).toBe(first);
    vi.setSystemTime(new Date("2026-03-31T09:59:59Z"));
    expect((await download(request())).status).toBe(200);
    expect((await store.readJob(job.id))?.deliveredAt).toBe(first);
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 0, files: 0 });
    vi.setSystemTime(new Date("2026-03-31T10:00:00Z"));
    expect((await download(request())).status).toBe(404);
    expect((await gift(request())).status).toBe(404);
    expect(toPublicPreview((await store.readJob(job.id))!, sessionId)).toMatchObject({
      digitalFileReady: false, giftRevealReady: false,
    });
    expect(await purgeExpiredCustomerFiles()).toEqual({ jobs: 1, files: 5 });
  });

  it("leaves framed plus file retention tied to physical delivery", async () => {
    const job = purchase();
    job.checkout!.selection = { ...selection, digitalOnly: false, digitalBump: true };
    await store.writeJob(job);
    expect((await download(request())).status).toBe(200);
    expect((await store.readJob(job.id))?.deliveredAt).toBeUndefined();
    expect(await purgeExpiredCustomerFiles(new Date("2026-05-01"))).toEqual({ jobs: 0, files: 0 });
  });

  it("checks cron authorization and reports partial deletion as retryable with aggregate counts only", async () => {
    await store.writeJob(fixture());
    const list = vi.spyOn(store, "listJobs");
    expect((await cleanup(request())).status).toBe(401);
    expect(list).not.toHaveBeenCalled();
    const authorized = () => cleanup(request({ headers: { authorization: "Bearer fixture" } }));
    vi.spyOn(files, "deletePrivate").mockRejectedValueOnce(new Error("private-path"));
    const first = await authorized();
    expect(first.status).toBe(503);
    const body = await first.json();
    expect(body).toMatchObject({ ok: false, jobs: 0, files: 4, failedJobs: 1, failedFiles: 1 });
    expect(JSON.stringify(body)).not.toContain("private-path");
    const retry = await authorized();
    expect(retry.status).toBe(200);
    expect(await retry.json()).toMatchObject({ ok: true, jobs: 1, files: 1 });
  });

  it("reports index failures without exposing the exception", async () => {
    vi.spyOn(store, "listJobs").mockRejectedValueOnce(new Error("private-path"));
    const response = await cleanup(request({ headers: { authorization: "Bearer fixture" } }));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, cleanupUnavailable: true });
    expect(JSON.stringify(body)).not.toContain("private-path");
  });

  it("never starts the deletion clock for the wrong delivery", async () => {
    vi.stubEnv("ARTELO_API_KEY", "fixture");
    const job = purchase({ artelo: {
      mode: "api", id: "expected-id", status: "pending", isTestOrder: false, orderId: "private-order",
    }, checkout: undefined });
    await store.writeJob(job);
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ id: "different-id", status: "Delivered" }));
    const response = await cleanup(request({ headers: { authorization: "Bearer fixture" } }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, jobs: 0, files: 0, deliverySync: { delivered: 0, errors: 1 } });
    expect((await store.readJob(job.id))?.deliveredAt).toBeUndefined();
  });

  it("still purges expired files when delivery sync fails and keeps provider data out of logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("ARTELO_API_KEY", "fixture");
    const job = purchase({ id: "b".repeat(32), artelo: {
      mode: "api", id: "private-id", status: "pending", isTestOrder: false, orderId: "private-order",
    }, checkout: undefined, uploads: [], print: undefined, giftReveal: undefined, originalPreview: undefined, preview: undefined });
    await store.writeJob(job);
    await store.writeJob(fixture());
    const response = await cleanup(request({ headers: { authorization: "Bearer fixture" } }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, jobs: 1, files: 5, deliverySync: { errors: 1 } });
    expect(records.size).toBe(1);
    expect(log).not.toHaveBeenCalled();
  });
});
