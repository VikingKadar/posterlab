import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import { readJob, writeJob } from "@/lib/jobs";
import { deletionDeadline } from "@/lib/env";
import { processPreview, startPreview } from "@/lib/previews";
import { MemoryRateLimitStore } from "@/lib/rate-limit";
import { assertStripeKeyIsTest } from "@/lib/stripe-checkout";
import { parseShippingAddress } from "@/lib/shipping";
import { purgeExpiredCustomerFiles } from "@/lib/jobs";
import { readDataFile } from "@/lib/storage";

let directory: string | undefined;
const originalDataDir = process.env.DATA_DIR;

afterEach(async () => {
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

async function samplePhoto(): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 80, channels: 3, background: "#884455" },
  })
    .png()
    .toBuffer();
}

describe("preview to paid order", () => {
  it("makes a watermarked preview, then one test printer order after payment", async () => {
    await useTempDataDir();
    delete process.env.GEMINI_API_KEY;
    delete process.env.ARTELO_API_KEY;
    const store = new MemoryRateLimitStore();
    const created = await startPreview({
      sessionId: "a".repeat(32),
      ip: "203.0.113.10",
      styleId: "royal-valentine",
      files: [{ bytes: await samplePhoto() }],
      store,
    });
    const queued = await readJob(created.id);
    expect(queued?.status).toBe("queued");
    expect(queued?.print).toBeUndefined();
    expect(Date.parse(queued?.deleteAfter ?? "")).toBe(
      deletionDeadline(new Date(queued?.createdAt ?? "")).getTime(),
    );

    await processPreview(created.id);
    const ready = await readJob(created.id);
    expect(ready?.status).toBe("ready");
    expect(ready?.provider).toBe("mock");
    expect(ready?.preview?.mimeType).toBe("image/jpeg");
    const previewBytes = await readDataFile(ready?.preview?.relativePath ?? "");
    expect(previewBytes[0]).toBe(0xff);

    const shipping = parseShippingAddress({
      name: "Maya Chen",
      email: "maya@example.com",
      street1: "1842 Larkin St",
      city: "San Francisco",
      state: "CA",
      zipcode: "94109",
      country: "US",
    });
    const paid = await fulfillPaidPreview({
      previewId: created.id,
      stripeSessionId: `mock_cs_${created.id}`,
      shipping,
      checkoutMode: "mock",
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.duplicate).toBe(false);
    expect(paid.job.artelo).toMatchObject({ mode: "mock", status: "Ignored", isTestOrder: true });
    expect(paid.job.print?.relativePath.startsWith("prints/")).toBe(true);

    const again = await fulfillPaidPreview({
      previewId: created.id,
      stripeSessionId: `mock_cs_${created.id}`,
      shipping,
      checkoutMode: "mock",
    });
    expect(again.ok && again.duplicate).toBe(true);
    if (again.ok) expect(again.job.artelo?.id).toBe(paid.job.artelo?.id);
  }, 30_000);

  it("blocks a fourth preview in the same session and deletes expired files", async () => {
    await useTempDataDir();
    const store = new MemoryRateLimitStore();
    const photo = await samplePhoto();
    for (let count = 0; count < 3; count += 1) {
      await startPreview({
        sessionId: "b".repeat(32),
        ip: `198.51.100.${count}`,
        styleId: "watercolor-sweetheart",
        files: [{ bytes: photo }],
        store,
      });
    }
    await expect(
      startPreview({
        sessionId: "b".repeat(32),
        ip: "198.51.100.40",
        styleId: "watercolor-sweetheart",
        files: [{ bytes: photo }],
        store,
      }),
    ).rejects.toBeInstanceOf(AppError);

    const created = await startPreview({
      sessionId: "c".repeat(32),
      ip: "198.51.100.41",
      styleId: "dad-my-king",
      files: [{ bytes: photo }],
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

  it("refuses a live Stripe secret unless explicitly allowed", () => {
    expect(() => assertStripeKeyIsTest("sk_live_example")).toThrow(/Live Stripe keys/);
    expect(() => assertStripeKeyIsTest("sk_test_example")).not.toThrow();
  });
});
