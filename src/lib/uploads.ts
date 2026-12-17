import type { ImageMimeType } from "@/lib/types";
import { AppError } from "@/lib/errors";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const MIME_EXTENSION: Record<ImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function extensionForMime(mimeType: ImageMimeType): string {
  return MIME_EXTENSION[mimeType];
}

export function detectImageMime(bytes: Uint8Array): ImageMimeType | null {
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
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function validateUpload(bytes: Uint8Array): ImageMimeType {
  if (bytes.byteLength === 0) {
    throw new AppError("That file is empty. Choose a JPG, PNG, or WebP photo.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("Photos need to be 10 MB or smaller.");
  }
  const mimeType = detectImageMime(bytes);
  if (!mimeType) {
    throw new AppError("Use a JPG, PNG, or WebP photo.");
  }
  return mimeType;
}
