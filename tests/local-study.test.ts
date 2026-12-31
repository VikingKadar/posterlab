import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { styleForScene } from "@/lib/collections";
import { listJobs, readJob, toPublicPreview } from "@/lib/jobs";
import { processPreview, retryPreview, startPreview } from "@/lib/previews";
import { LOCAL_STUDY, memorialCaption } from "@/lib/providers/local-study";
import { MemoryRateLimitStore } from "@/lib/rate-limit";
import { readDataFile } from "@/lib/storage";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import { scenes } from "@/lib/studio-catalog";
import { getStyle, isStyleId, publicStyles } from "@/lib/styles";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "posterlab-study-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("POSTERLAB_FLOWS", "1");
  vi.stubEnv("POSTERLAB_STUDIO", "0");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "false");
  vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED", "false");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("No external requests in local mode.")));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

async function sample() {
  const bytes = await sharp({
    create: { width: 750, height: 1000, background: "#90353a", channels: 3 },
  }).jpeg().toBuffer();
  return {
    sessionId: "a".repeat(32), ip: "192.0.2.1", files: [{ bytes }], store: new MemoryRateLimitStore(),
  };
}

describe("private local photo studies", () => {
  it("only exposes the extended catalog when explicitly opted in without external services", () => {
    expect(publicStyles()).toHaveLength(3);
    for (const scene of scenes) {
      expect(getStyle(styleForScene(scene))?.name).toBe(scene.name);
      expect(isStyleId(styleForScene(scene))).toBe(true);
    }
    expect(getStyle("D1")).toBeUndefined();
    expect(getStyle("M6")).toBeUndefined();
    vi.stubEnv("GEMINI_API_KEY", "disabled-test-fixture");
    expect(getStyle("M1")).toBeUndefined();
    vi.stubEnv("GEMINI_API_KEY", undefined);
    vi.stubEnv("POSTERLAB_FLOWS", "0");
    expect(isStyleId("C5")).toBe(false);
    expect(isStyleId("royal")).toBe(true);
  });

  it("keeps all 15 styles distinct from upload to private preview and mock checkout", async () => {
    const source = await sample();
    const outputs = new Set<string>();
    for (const scene of scenes) {
      const styleId = styleForScene(scene);
      const created = await startPreview({
        ...source, store: new MemoryRateLimitStore(), styleId,
        ...(styleId === "C5" && { memorialName: "Lúčka & Max", memorialYears: "2010 - 2025" }),
      });
      const queued = await readJob(created.id);
      expect(queued?.status).toBe("queued");
      await processPreview(created.id);
      const job = await readJob(created.id);
      expect(job).toMatchObject({ status: "ready", model: LOCAL_STUDY, provider: "mock" });
      expect(JSON.stringify(job)).not.toMatch(/Lúčka|2010 - 2025/);
      await expect(readDataFile(queued!.uploads[0]!.relativePath)).rejects.toMatchObject({ code: "ENOENT" });
      const visible = toPublicPreview(job!);
      expect(visible).toMatchObject({ styleId, styleName: scene.name, hasPreview: true, paid: false, digitalFileReady: false });
      expect(JSON.stringify(visible)).not.toMatch(/originals\/|uploads\/|previews\/|Lúčka|relativePath/);
      const bytes = await readDataFile(job!.preview!.relativePath);
      expect(await sharp(bytes).metadata()).toMatchObject({ width: 600, height: 800, format: "jpeg" });
      expect((await sharp(bytes).metadata()).exif).toBeUndefined();
      outputs.add(bytes.toString("base64"));
      if (styleId === "gallery") {
        // The uniform red input must survive in the center alongside bright, baked-in watermark strokes.
        const pixels = await sharp(bytes).extract({ left: 185, top: 285, width: 200, height: 200 }).raw().toBuffer();
        let marks = 0, red = 0;
        for (let n = 0; n < pixels.length; n += 3) {
          if (pixels[n + 1]! > 160) marks++;
          if (pixels[n]! > 110 && pixels[n + 1]! < 90) red++;
        }
        expect(marks).toBeGreaterThan(200);
        expect(red).toBeGreaterThan(30_000);
      }
      if (styleId === "C5") {
        const original = await readDataFile(job!.originalPreview!.relativePath);
        const plate = await sharp(original).extract({ left: 250, top: 2050, width: 1250, height: 245 }).greyscale().raw().toBuffer();
        expect(plate.some(v => v > 150)).toBe(true);
        expect(plate.some(v => v < 60)).toBe(true);
      }
      const checkout = await createCheckoutForPreview({
        previewId: created.id, origin: "http://localhost:3000",
        selection: { frame: "oak", pack: "single", digitalBump: false },
      });
      expect(checkout).toMatchObject({ mode: "mock", amountCents: 9900 });
    }
    expect(outputs.size).toBe(15);
    expect(fetch).not.toHaveBeenCalled();
  }, 60_000);

  it("refuses to process a queued local photo after changing to an external provider", async () => {
    const job = await startPreview({ ...await sample(), styleId: "gallery" });
    vi.stubEnv("GEMINI_API_KEY", "disabled-test-fixture");
    await processPreview(job.id);
    expect(await readJob(job.id)).toMatchObject({ status: "failed" });
    await expect(retryPreview(job.id)).rejects.toMatchObject({ status: 404 });
    await expect(startPreview({ ...await sample(), styleId: "royal" })).rejects.toMatchObject({ status: 503 });
    expect(await listJobs()).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("validates optional dedication text before consuming a preview or storing a photo", async () => {
    expect(memorialCaption()).toBeNull();
    expect(memorialCaption("  Lúčka & Max ", "2010 - 2025")).toEqual({ name: "Lúčka & Max", years: "2010–2025" });
    expect(memorialCaption("Luna", "2020")).toEqual({ name: "Luna", years: "2020" });
    const source = await sample();
    for (const [styleId, memorialName, memorialYears] of [
      ["M4", "Luna", ""], ["C5", "<svg>", ""], ["C5", "x".repeat(27), ""],
      ["C5", "", "2025–2010"], ["C5", "", "yesterday"],
    ] as const) {
      await expect(startPreview({ ...source, styleId, memorialName, memorialYears })).rejects.toMatchObject({ status: 400 });
    }
    expect(await listJobs()).toEqual([]);
    expect(source.store.peek("preview:session:" + source.sessionId)).toBe(0);
  });
});
