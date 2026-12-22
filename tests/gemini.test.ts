import { afterEach, describe, expect, it } from "vitest";
import { buildGeminiGenerateBody, extractGeminiImage, previewModel } from "@/lib/providers/gemini";

const originalModel = process.env.GEMINI_PREVIEW_MODEL;
afterEach(() => {
  if (originalModel === undefined) delete process.env.GEMINI_PREVIEW_MODEL;
  else process.env.GEMINI_PREVIEW_MODEL = originalModel;
});

describe("gemini request", () => {
  it("defaults to Nano Banana 3 and sends store:false with the photo and 3:4 2K image config", () => {
    delete process.env.GEMINI_PREVIEW_MODEL;
    expect(previewModel()).toBe("gemini-nano-banana-3");
    const body = buildGeminiGenerateBody({
      label: "The Royal",
      prompt: "Keep the pet recognizable. No text.",
      images: [{ mimeType: "image/jpeg", bytes: Buffer.from("photo") }],
      imageSize: "2K",
    });
    expect(body.store).toBe(false);
    expect(body.input[0]).toEqual({ type: "text", text: "Keep the pet recognizable. No text." });
    expect(body.input[1]).toEqual({ type: "image", mime_type: "image/jpeg", data: Buffer.from("photo").toString("base64") });
    expect(body.response_format).toMatchObject({ image_size: "2K", aspect_ratio: "3:4" });
    expect(JSON.stringify(body)).not.toContain("api-key");
  });

  it("reads the image from an interactions response and refuses an empty one", () => {
    const image = extractGeminiImage({ output_image: { data: Buffer.from("png").toString("base64") } });
    expect(image.bytes.toString()).toBe("png");
    expect(() => extractGeminiImage({})).toThrow(/did not return an image/);
  });
});
