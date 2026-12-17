import sharp from "sharp";
import { PREVIEW_MAX_EDGE, PRINT_HEIGHT, PRINT_WIDTH } from "@/lib/product";

export function watermarkSvg(width: number, height: number): string {
  const fontSize = Math.max(28, Math.round(width / 16));
  const step = Math.max(fontSize + 36, Math.round(height / 7));
  const rows: string[] = [];
  for (let index = -2; index < 16; index += 1) {
    const y = index * step;
    rows.push(
      `<text x="0" y="${y}" font-size="${fontSize}" font-family="Arial, Helvetica, sans-serif" fill="rgba(255,255,255,0.78)" stroke="rgba(30,12,16,0.45)" stroke-width="1">POSTERLAB PREVIEW</text>`,
    );
  }
  const centerX = Math.round(width / 2);
  const centerY = Math.round(height / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g transform="rotate(-32 ${centerX} ${centerY})">${rows.join("")}</g></svg>`;
}

/** Low-resolution JPEG with a diagonal watermark. This is the only image shown before payment. */
export async function toWatermarkedPreview(input: Buffer): Promise<Buffer> {
  const metadata = await sharp(input, { failOn: "none" }).rotate().metadata();
  const sourceWidth = metadata.width ?? PREVIEW_MAX_EDGE;
  const sourceHeight = metadata.height ?? PREVIEW_MAX_EDGE;
  const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const resized = await sharp(input, { failOn: "none" })
    .rotate()
    .resize(width, height, { fit: "fill" })
    .png()
    .toBuffer();
  return sharp(resized)
    .composite([{ input: Buffer.from(watermarkSvg(width, height)), top: 0, left: 0 }])
    .jpeg({ quality: 68 })
    .toBuffer();
}

/**
 * Full-resolution print file. No watermark.
 * Fitted to 12×16 at 300 dpi. Model output near 4K is only lightly upscaled.
 */
export async function toPrintFile(input: Buffer): Promise<Buffer> {
  return sharp(input, { failOn: "none" })
    .rotate()
    .resize(PRINT_WIDTH, PRINT_HEIGHT, { fit: "cover", position: "centre" })
    .jpeg({ quality: 90 })
    .withMetadata({ density: 300 })
    .toBuffer();
}
