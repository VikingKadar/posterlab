import { afterEach, describe, expect, it } from "vitest";
import {
  buildGeminiGenerateBody,
  extractGeminiImage,
  geminiGenerateUrl,
  previewModel,
} from "@/lib/providers/gemini";

const originalModel = process.env.GEMINI_PREVIEW_MODEL;
afterEach(() => {
  if (originalModel === undefined) delete process.env.GEMINI_PREVIEW_MODEL;
  else process.env.GEMINI_PREVIEW_MODEL = originalModel;
});

describe("gemini request", () => {
  it("defaults to Nano Banana 3 and sends the prompt, photo and 3:4 1K image config", () => {
    delete process.env.GEMINI_PREVIEW_MODEL;
    expect(previewModel()).toBe("gemini-nano-banana-3");
    const body = buildGeminiGenerateBody({
      label: "The Royal",
      prompt: "Keep the pet recognizable. No text.",
      images: [{ mimeType: "image/jpeg", bytes: Buffer.from("photo") }],
      imageSize: "1K",
    });
    expect(body.contents[0]?.parts[0]).toEqual({ text: "Keep the pet recognizable. No text." });
    expect(body.contents[0]?.parts[1]).toEqual({
      inline_data: { mime_type: "image/jpeg", data: Buffer.from("photo").toString("base64") },
    });
    expect(body.generationConfig).toEqual({
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "3:4", imageSize: "1K" },
    });
    expect(JSON.stringify(body)).not.toContain("api-key");
    expect(geminiGenerateUrl("gemini-nano-banana-3")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent",
    );
  });

  it("reads the image part and refuses a blocked prompt", () => {
    const image = extractGeminiImage({
      candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: Buffer.from("png").toString("base64") } }] } }],
    });
    expect(image.bytes.toString()).toBe("png");
    expect(() => extractGeminiImage({ promptFeedback: { blockReason: "SAFETY" } })).toThrow(/declined/);
  });
});
