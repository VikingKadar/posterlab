import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toPrintFile, toWatermarkedPreview } from "@/lib/images";
import { PREVIEW_MAX_EDGE, PRINT_HEIGHT, PRINT_WIDTH } from "@/lib/product";

describe("image files", () => {
  it("watermarks a small jpeg and keeps the print file at 12×16 and 300 dpi", async () => {
    const source = await sharp({
      create: { width: 1400, height: 1800, channels: 3, background: "#335577" },
    })
      .png()
      .toBuffer();

    const preview = await toWatermarkedPreview(source);
    const previewMeta = await sharp(preview).metadata();
    expect(preview[0]).toBe(0xff);
    expect(preview[1]).toBe(0xd8);
    expect(Math.max(previewMeta.width ?? 0, previewMeta.height ?? 0)).toBeLessThanOrEqual(PREVIEW_MAX_EDGE);
    expect(previewMeta.width).toBeLessThan(PRINT_WIDTH);

    const printFile = await toPrintFile(source);
    const printMeta = await sharp(printFile).metadata();
    expect(printMeta.width).toBe(PRINT_WIDTH);
    expect(printMeta.height).toBe(PRINT_HEIGHT);
    expect(printMeta.format).toBe("jpeg");
    expect(printMeta.density).toBe(300);
  });
});
