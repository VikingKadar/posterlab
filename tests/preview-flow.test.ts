import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { aiDailyBudgetUsd, unpurchasedDeleteAfter } from "@/lib/env";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import { listJobs, purgeExpiredCustomerFiles, readJob, writeJob } from "@/lib/jobs";
import { createCheckoutForPreview, assertStripeKeyIsTest } from "@/lib/stripe-checkout";
import { processPreview, startPreview } from "@/lib/previews";
import { PRODUCT } from "@/lib/product";
import { MemoryRateLimitStore, aiBudgetSpent, reserveAiBudget } from "@/lib/rate-limit";
import { parseShippingAddress } from "@/lib/shipping";
import { readDataFile } from "@/lib/storage";
import { UUID_PATTERN } from "@/lib/tracking-events";

let directory: string | undefined;
const originalDataDir = process.env.DATA_DIR;
const ENV_KEYS = ["GEMINI_API_KEY", "TOPAZ_API_KEY", "ARTELO_API_KEY", "STRIPE_SECRET_KEY", "NEXT_PUBLIC_APP_URL"];
const originals = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

afterEach(async () => {
  for (const key of ENV_KEYS) {
    const original = originals[key];
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
  if (directory) {
    await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});

async function useTempDataDir(): Promise<void> {
  directory = await mkdtemp(path.join(tmpdir(), "posterlab-"));
  process.env.DATA_DIR = directory;
}

function clearProviders(): void {
  delete process.env.GEMINI_API_KEY;
  delete process.env.TOPAZ_API_KEY;
  delete process.env.ARTELO_API_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.NEXT_PUBLIC_APP_URL;
}

async function samplePhoto(): Promise<Buffer> {
  return sharp({
    create: { width: 90, height: 120, channels: 3, background: "#884455" },
  })
    .jpeg()
    .toBuffer();
}

const shipping = parseShippingAddress({
  name: "Maya Chen",
  email: "maya@example.com",
  street1: "1842 Larkin St",
  city: "San Francisco",
  state: "CA",
  zipcode: "94109",
  country: "US",
});

describe("preview to paid order", () => {
  it("makes a ≤800px watermarked preview, then a $114 order with local upscale, test printer order and Gift Reveal PDF", async () => {
    await useTempDataDir();
    clearProviders();
    const store = new MemoryRateLimitStore();
    const created = await startPreview({
      sessionId: "a".repeat(32),
      ip: "203.0.113.10",
      styleId: "royal",
      files: [{ bytes: await samplePhoto() }],
      store,
    });
    expect(created.previewNum).toBe(1);
    expect(created.upload).toMatchObject({ mimeType: "image/jpeg", convertedHeic: false });
    const queued = await readJob(created.id);
    expect(queued?.status).toBe("queued");
    expect(queued?.print).toBeUndefined();
    expect(queued?.originalPreview).toBeUndefined();
    expect(Date.parse(queued?.deleteAfter ?? "")).toBe(
      unpurchasedDeleteAfter(new Date(queued?.createdAt ?? "")).getTime(),
    );

    await processPreview(created.id);
    const ready = await readJob(created.id);
    expect(ready?.status).toBe("ready");
    expect(ready?.provider).toBe("mock");
    expect(ready?.preview?.mimeType).toBe("image/jpeg");
    expect(ready?.preview?.relativePath.startsWith("previews/")).toBe(true);
    expect(ready?.originalPreview?.relativePath.startsWith("originals/")).toBe(true);
    const previewBytes = await readDataFile(ready?.preview?.relativePath ?? "");
    const previewMeta = await sharp(previewBytes).metadata();
    expect(Math.max(previewMeta.width ?? 0, previewMeta.height ?? 0)).toBeLessThanOrEqual(800);
    expect(previewBytes[0]).toBe(0xff);

    const checkout = await createCheckoutForPreview({
      previewId: created.id,
      origin: "http://localhost:3000",
      selection: { frame: "oak", pack: "single", digitalBump: true },
      attribution: { utm_source: "meta", utm_medium: "paid_social", utm_campaign: "valentines" },
    });
    expect(checkout.mode).toBe("mock");
    expect(checkout.amountCents).toBe(11400);
    expect(checkout.valueDollars).toBe(114);
    expect(checkout.isNew).toBe(true);
    expect(UUID_PATTERN.test(checkout.eventId)).toBe(true);
    const withCheckout = await readJob(created.id);
    expect(withCheckout?.checkout?.selection).toEqual({ frame: "oak", pack: "single", digitalBump: true, digitalOnly: false });
    expect(withCheckout?.checkout?.amountCents).toBe(11400);

    const confirm = () => fulfillPaidPreview({
      previewId: created.id,
      stripeSessionId: checkout.sessionId,
      mockCheckoutVersion: checkout.eventId,
      shipping,
      checkoutMode: "mock",
    });
    const results = await Promise.all([confirm(), confirm()]);
    const paid = results.find((result) => result.ok && !result.duplicate);
    const repeated = results.find((result) => result.ok && result.duplicate);
    expect(repeated?.ok).toBe(true);
    expect(paid?.ok).toBe(true);
    if (!paid?.ok || !repeated?.ok) return;
    expect(repeated.job.paidSessions).toHaveLength(1);
    expect(repeated.job.artelo?.id).toBe(paid.job.artelo?.id);
    expect(paid.duplicate).toBe(false);
    expect(paid.job.artelo).toMatchObject({ mode: "mock", status: "Ignored", isTestOrder: true });
    expect(paid.job.print?.relativePath.startsWith("prints/")).toBe(true);
    expect(paid.job.printMeta).toMatchObject({
      width: PRODUCT.printWidth,
      height: PRODUCT.printHeight,
      dpi: 300,
      upscaleProvider: "local",
      model: "local-lanczos-mock",
    });
    const printMeta = await sharp(await readDataFile(paid.job.print?.relativePath ?? "")).metadata();
    expect(printMeta.width).toBe(3675);
    expect(printMeta.height).toBe(4875);
    expect(Math.round(printMeta.density ?? 0)).toBe(300);

    // Gift Reveal PDF exists immediately and has the two-page PDF structure.
    expect(paid.job.giftReveal?.relativePath).toBe(`gifts/${created.id}.pdf`);
    const pdfBytes = await readFile(path.join(directory!, "gifts", `${created.id}.pdf`));
    expect(pdfBytes.subarray(0, 4).toString()).toBe("%PDF");
    const pdf = await PDFDocument.load(pdfBytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getTitle()).toContain("Gift Reveal");

    const again = await confirm();
    expect(again.ok && again.duplicate).toBe(true);
    if (again.ok) expect(again.job.artelo?.id).toBe(paid.job.artelo?.id);
  }, 45_000);

  it("blocks a third preview in the same 24h session limit", async () => {
    await useTempDataDir();
    clearProviders();
    const store = new MemoryRateLimitStore();
    const photo = await samplePhoto();
    for (let count = 0; count < 2; count += 1) {
      await startPreview({
        sessionId: "b".repeat(32),
        ip: `198.51.100.${count}`,
        styleId: count === 0 ? "gallery" : "scandinavian",
        files: [{ bytes: photo }],
        store,
      });
    }
    await expect(
      startPreview({
        sessionId: "b".repeat(32),
        ip: "198.51.100.40",
        styleId: "royal",
        files: [{ bytes: photo }],
        store,
      }),
    ).rejects.toMatchObject({ code: "PREVIEW_LIMIT" });
    expect((await listJobs()).length).toBe(2);
    expect((await listJobs()).map((job) => job.previewNum).sort()).toEqual([1, 2]);
  });

  it("purges an expired unpurchased preview and all its files", async () => {
    await useTempDataDir();
    clearProviders();
    const store = new MemoryRateLimitStore();
    const created = await startPreview({
      sessionId: "c".repeat(32),
      ip: "198.51.100.41",
      styleId: "gallery",
      files: [{ bytes: await samplePhoto() }],
      store,
    });
    const job = await readJob(created.id);
    if (!job) throw new Error("missing job");
    job.deleteAfter = new Date(Date.now() - 1000).toISOString();
    await writeJob(job);
    const purged = await purgeExpiredCustomerFiles(new Date());
    expect(purged.jobs).toBe(1);
    expect(await readJob(created.id)).toBeNull();
  });

  it("trips the $25/day breaker before calling Gemini and does not charge the attempt", async () => {
    await useTempDataDir();
    clearProviders();
    process.env.GEMINI_API_KEY = "dummy-not-called";
    const store = new MemoryRateLimitStore();
    const now = new Date();
    const cap = aiDailyBudgetUsd();
    await reserveAiBudget(store, cap - 0.01, cap, now);
    const before = await aiBudgetSpent(store, now);
    await expect(
      startPreview({
        sessionId: "d".repeat(32),
        ip: "198.51.100.42",
        styleId: "royal",
        files: [{ bytes: await samplePhoto() }],
        store,
        now,
      }),
    ).rejects.toMatchObject({ code: "AI_BUDGET_EXCEEDED" });
    expect(await aiBudgetSpent(store, now)).toBeCloseTo(before, 6);
    expect((await listJobs()).length).toBe(0);
  });

  it("refuses a live Stripe secret unless explicitly allowed", () => {
    expect(() => assertStripeKeyIsTest("sk_live_example")).toThrow(/Live Stripe keys/);
    expect(() => assertStripeKeyIsTest("sk_test_example")).not.toThrow();
  });

  it("rejects the old style ids", async () => {
    await useTempDataDir();
    clearProviders();
    await expect(
      startPreview({
        sessionId: "e".repeat(32),
        ip: "198.51.100.43",
        styleId: "royal-valentine",
        files: [{ bytes: await samplePhoto() }],
        store: new MemoryRateLimitStore(),
      }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
