import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { convertHeicToJpeg } from "@/lib/heic";
import { AppError } from "@/lib/errors";
import { detectImageMime, validateUpload } from "@/lib/uploads";

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

describe("uploads", () => {
  it("accepts jpeg, png, webp and HEIC from magic bytes", () => {
    const jpeg = bytes(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x10);
    const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00);
    const webp = bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
    const heic = bytes(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63);
    expect(validateUpload(jpeg)).toBe("image/jpeg");
    expect(validateUpload(png)).toBe("image/png");
    expect(detectImageMime(webp)).toBe("image/webp");
    expect(validateUpload(heic)).toBe("image/heic");
  });

  it("converts a real HEIC file to JPEG", async () => {
    const fixture = await readFile(path.join(process.cwd(), "tests", "fixtures", "sample.heic"));
    expect(detectImageMime(fixture)).toBe("image/heic");
    const jpeg = await convertHeicToJpeg(fixture);
    expect(jpeg[0]).toBe(0xff);
    expect(jpeg[1]).toBe(0xd8);
    expect(jpeg.length).toBeGreaterThan(1000);
  });

  it("rejects other types, empty files, and files over 10 MB", () => {
    expect(() => validateUpload(bytes(0x47, 0x49, 0x46, 0x38))).toThrow(AppError);
    expect(() => validateUpload(new Uint8Array())).toThrow(/empty/);
    const huge = new Uint8Array(10 * 1024 * 1024 + 1);
    huge[0] = 0xff;
    huge[1] = 0xd8;
    huge[2] = 0xff;
    expect(() => validateUpload(huge)).toThrow(/10 MB/);
  });
});
