import sharp from "sharp";
import { PRODUCT } from "@/lib/product";

export function watermarkSvg(width: number, height: number): string {
  const fontSize = Math.max(24, Math.round(width / 17));
  const step = Math.max(fontSize + 34, Math.round(height / 7));
  const rows: string[] = [];
  for (let index = -2; index < 18; index += 1) {
    const y = index * step;
    rows.push(
      `<text x="0" y="${y}" font-size="${fontSize}" font-family="Arial, Helvetica, sans-serif" fill="rgba(255,255,255,0.72)" stroke="rgba(28,28,28,0.38)" stroke-width="1">POSTERLAB PREVIEW</text>`,
    );
  }
  const centerX = Math.round(width / 2);
  const centerY = Math.round(height / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g transform="rotate(-32 ${centerX} ${centerY})">${rows.join("")}</g></svg>`;
}

/**
 * Low-resolution watermarked JPEG shown before payment. Long edge is at most 800px
 * (locked preview spec), so it cannot be reused as a print master.
 */
export async function toWatermarkedPreview(input: Buffer, dedication = false): Promise<Buffer> {
  const metadata = await sharp(input, { failOn: "none" }).rotate().metadata();
  const sourceWidth = metadata.width ?? PRODUCT.previewMaxEdge;
  const sourceHeight = metadata.height ?? PRODUCT.previewMaxEdge;
  const scale = Math.min(1, PRODUCT.previewMaxEdge / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const resized = await sharp(input, { failOn: "none" })
    .rotate()
    .resize(width, height, { fit: "fill" })
    .png()
    .toBuffer();
  // The local C5 caption uses the bottom 360 pixels of the 2336px master.
  // Keep the text legible while marking the portrait above it.
  const markedHeight = dedication ? Math.max(1, Math.floor(height * (1 - 360 / 2336))) : height;
  return sharp(resized)
    .composite([{ input: Buffer.from(watermarkSvg(width, markedHeight)), top: 0, left: 0 }])
    .jpeg({ quality: 72 })
    .toBuffer();
}

/**
 * Normalize a Topaz result (or the local mock upscale) into the exact Artelo master:
 * 3675×4875 px, 300 DPI, sRGB JPEG, no watermark.
 */
export async function toPrintMaster(input: Buffer): Promise<Buffer> {
  return sharp(input, { failOn: "none" })
    .rotate()
    .resize(PRODUCT.printWidth, PRODUCT.printHeight, {
      fit: "cover",
      position: "centre",
      kernel: sharp.kernel.lanczos3,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
    .withMetadata({ density: PRODUCT.printDpi })
    .toBuffer();
}

/** Local fallback used only when no Topaz key is configured. */
export async function localUpscale(input: Buffer): Promise<Buffer> {
  return toPrintMaster(input);
}

/** @deprecated Use toPrintMaster or localUpscale. Kept as a thin alias for older imports. */
export async function toPrintFile(input: Buffer): Promise<Buffer> {
  return toPrintMaster(input);
}
