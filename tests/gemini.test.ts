import { describe, expect, it } from "vitest";
import {
  buildGeminiGenerateBody,
  extractGeminiImage,
  geminiGenerateUrl,
} from "@/lib/providers/gemini";

describe("gemini request", () => {
  it("sends the prompt, the photo, and a 3:4 image size", () => {
    const body = buildGeminiGenerateBody({
      label: "Royal Valentine",
      prompt: "Keep the pet recognizable. No text.",
      images: [{ mimeType: "image/jpeg", bytes: Buffer.from("photo") }],
      imageSize: "1K",
    });
    expect(body.contents[0]?.parts[0]).toEqual({ text: "Keep the pet recognizable. No text." });
    expect(body.contents[0]?.parts[1]).toEqual({
      inline_data: { mime_type: "image/jpeg", data: Buffer.from("photo").toString("base64") },
    });
    expect(body.generationConfig.imageConfig).toEqual({ aspectRatio: "3:4", imageSize: "1K" });
    expect(JSON.stringify(body)).not.toContain("api-key");
    expect(geminiGenerateUrl("gemini-nano-banana-2.1")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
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
