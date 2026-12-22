import sharp from "sharp";

export const PHOTO_LIMITS = {
  maxPixels: 80_000_000,
  minShortEdge: 700,
  goodShortEdge: 1200,
  modelMaxEdge: 2048,
} as const;

export type PhotoMetrics = {
  width: number;
  height: number;
  meanLuma: number;
  p5: number;
  p95: number;
  sharpness: number;
};
export type PhotoVerdict = { decision: "accept" | "warn" | "reject"; reasons: string[] };

/**
 * Bakes in EXIF orientation, converts to sRGB, drops ALL metadata (EXIF, GPS, XMP) and bounds the size.
 * sharp strips metadata by default as long as keepExif/keepMetadata/withMetadata is not called.
 * HEIC must be converted to JPEG first (existing lib/heic.ts).
 */
export async function normalizePhoto(input: Buffer): Promise<{ bytes: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(input, { failOn: "error", limitInputPixels: PHOTO_LIMITS.maxPixels })
    .autoOrient()
    .resize({ width: PHOTO_LIMITS.modelMaxEdge, height: PHOTO_LIMITS.modelMaxEdge, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer({ resolveWithObject: true });
  return { bytes: data, width: info.width, height: info.height };
}

/** Free technical gate that runs before any paid AI call. */
export async function measurePhoto(normalized: Buffer): Promise<PhotoMetrics> {
  const meta = await sharp(normalized).metadata();
  const { data, info } = await sharp(normalized)
    .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const at = (x: number, y: number) => data[(y * w + x) * channels]!;
  const hist = new Uint32Array(256);
  let sum = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const v = at(x, y); hist[v]! += 1; sum += v; }
  const n = w * h;
  const percentile = (p: number) => { let c = 0; for (let i = 0; i < 256; i += 1) { c += hist[i]!; if (c >= p * n) return i; } return 255; };
  let lap = 0; let lap2 = 0; let m = 0;
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const v = 4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1);
    lap += v; lap2 += v * v; m += 1;
  }
  return {
    width: meta.width ?? 0, height: meta.height ?? 0,
    meanLuma: sum / n, p5: percentile(0.05), p95: percentile(0.95),
    sharpness: m ? lap2 / m - (lap / m) ** 2 : 0,
  };
}

/** Start values. Calibrate against the 10-photo matrix before launch; never reject on sharpness alone. */
export function judgePhoto(m: PhotoMetrics): PhotoVerdict {
  const reasons: string[] = [];
  const short = Math.min(m.width, m.height);
  if (short < PHOTO_LIMITS.minShortEdge) return { decision: "reject", reasons: ["too_small"] };
  if (m.p95 < 40) return { decision: "reject", reasons: ["too_dark"] };
  if (short < PHOTO_LIMITS.goodShortEdge) reasons.push("low_resolution");
  if (m.meanLuma < 50) reasons.push("dark");
  if (m.p5 > 200) reasons.push("overexposed");
  if (m.sharpness < 40) reasons.push("maybe_blurry");
  return { decision: reasons.length ? "warn" : "accept", reasons };
}
