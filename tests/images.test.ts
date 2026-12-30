import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toPrintMaster, toWatermarkedPreview } from "@/lib/images";
import { PRODUCT } from "@/lib/product";

describe("image files", () => {
  it("keeps the portrait marked and the dedication legible in the local memorial preview", async () => {
    const source = await sharp({create: { width: 600, height: 800, channels: 3, background: "#151515" }}).png().toBuffer();
    const result = await toWatermarkedPreview(source, true);
    const pixels = await sharp(result).greyscale().raw().toBuffer();
    expect(pixels.subarray(600 * 60, 600 * 620).some(p => p > 90)).toBe(true);
    expect(pixels.subarray(600 * 700).some(p => p > 90)).toBe(false);
  });
  it("watermarks to <=800px and makes the exact 3675×4875 @ 300 DPI print master", async () => {
    const source = await sharp({
      create: { width: 1400, height: 1800, channels: 3, background: "#335577" },
    })
      .png()
      .toBuffer();

    const preview = await toWatermarkedPreview(source);
    const previewMeta = await sharp(preview).metadata();
    expect(preview[0]).toBe(0xff);
    expect(preview[1]).toBe(0xd8);
    expect(Math.max(previewMeta.width ?? 0, previewMeta.height ?? 0)).toBeLessThanOrEqual(800);
    expect(previewMeta.width).toBe(622);
    expect(previewMeta.height).toBe(800);

    const printFile = await toPrintMaster(source);
    const printMeta = await sharp(printFile).metadata();
    expect(printMeta.width).toBe(PRODUCT.printWidth);
    expect(printMeta.height).toBe(PRODUCT.printHeight);
    expect(printMeta.width).toBe(3675);
    expect(printMeta.height).toBe(4875);
    expect(printMeta.format).toBe("jpeg");
    expect(Math.round(printMeta.density ?? 0)).toBe(300);
  });
});
