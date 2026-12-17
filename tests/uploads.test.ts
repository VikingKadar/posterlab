import { describe, expect, it } from "vitest";
import { detectImageMime, validateUpload } from "@/lib/uploads";
import { AppError } from "@/lib/errors";

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

describe("uploads", () => {
  it("accepts jpeg, png, and webp from magic bytes", () => {
    const jpeg = bytes(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x10);
    const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00);
    const webp = bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
    expect(validateUpload(jpeg)).toBe("image/jpeg");
    expect(validateUpload(png)).toBe("image/png");
    expect(detectImageMime(webp)).toBe("image/webp");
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
