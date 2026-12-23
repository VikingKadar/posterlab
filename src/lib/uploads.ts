import type { ImageMimeType } from "@/lib/types";
import { AppError } from "@/lib/errors";
import { PRODUCT } from "@/lib/product";

export const MAX_UPLOAD_BYTES = PRODUCT.maxUploadBytes;
export const MAX_UPLOAD_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

export type AcceptedUploadMime = ImageMimeType | "image/heic";

const MIME_EXTENSION: Record<ImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

export function extensionForMime(mimeType: ImageMimeType): string {
  return MIME_EXTENSION[mimeType];
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = "";
  for (let i = start; i < start + length && i < bytes.length; i += 1) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
}

export function detectImageMime(bytes: Uint8Array): AcceptedUploadMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 4) === "WEBP"
  ) {
    return "image/webp";
  }
  // ISO BMFF/HEIF: [uint32 box size]["ftyp"][major brand][minor version][compatible brands…]
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4).toLowerCase();
    if (HEIC_BRANDS.has(brand)) return "image/heic";
  }
  return null;
}

export function validateUpload(bytes: Uint8Array): AcceptedUploadMime {
  if (bytes.byteLength === 0) {
    throw new AppError("That file is empty. Choose a JPG, PNG, WebP or HEIC/HEIF photo.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError(`Photos need to be ${MAX_UPLOAD_MB} MB or smaller.`);
  }
  const mimeType = detectImageMime(bytes);
  if (!mimeType) {
    throw new AppError("Use a JPG, PNG, WebP or HEIC/HEIF photo.");
  }
  return mimeType;
}
