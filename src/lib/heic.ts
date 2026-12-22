import { AppError } from "@/lib/errors";

/**
 * Convert iPhone HEIC/HEIF uploads to JPEG on the server.
 * The dynamic import keeps libheif out of the client bundle.
 */
export async function convertHeicToJpeg(bytes: Buffer): Promise<Buffer> {
  try {
    const heicConvertModule = await import("heic-convert");
    const convert = heicConvertModule.default ?? (heicConvertModule as unknown as (options: {
      buffer: Buffer;
      format: "JPEG";
      quality: number;
    }) => Promise<Buffer>);
    const converted = await convert({ buffer: bytes, format: "JPEG", quality: 0.92 });
    return Buffer.isBuffer(converted) ? converted : Buffer.from(converted);
  } catch (error) {
    console.error("[heic] conversion failed", error instanceof Error ? error.message : "unknown error");
    throw new AppError("We couldn't read that HEIC photo. Try another photo or export it as JPG.", 422);
  }
}
