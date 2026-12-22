import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import type { GenerationRequest, GenerationResult, ImageProvider } from "@/lib/providers/types";

const MODEL = "gemini-nano-banana-3";

/** Locked preview model: Nano Banana 3 at 2K, 3:4. Every call passes store: false. */
export function previewModel(): string {
  return process.env.GEMINI_PREVIEW_MODEL || MODEL;
}

/**
 * Interactions API body for Nano Banana 3. `store: false` is mandatory: without it,
 * the paid tier retains customer photos for 55 days, which breaks the 72-hour promise.
 */
export function buildGeminiGenerateBody(request: GenerationRequest) {
  return {
    model: previewModel(),
    store: false,
    input: [
      { type: "text" as const, text: request.prompt },
      ...request.images.map((image) => ({
        type: "image" as const,
        mime_type: image.mimeType,
        data: image.bytes.toString("base64"),
      })),
    ],
    generation_config: { thinking_level: "medium" as const },
    response_format: {
      type: "image" as const,
      mime_type: "image/png" as const,
      aspect_ratio: "3:4" as const,
      image_size: request.imageSize,
    },
  };
}

export function extractGeminiImage(payload: unknown): { mimeType: string; bytes: Buffer } {
  if (!payload || typeof payload !== "object") {
    throw new AppError("The image service returned an empty response.", 502);
  }
  const record = payload as { output_image?: { data?: string } };
  const data = record.output_image?.data;
  if (!data || typeof data !== "string" || data.length === 0) {
    throw new AppError("The image service did not return an image.", 502);
  }
  return { mimeType: "image/png", bytes: Buffer.from(data, "base64") };
}

export class GeminiImageProvider implements ImageProvider {
  readonly name = "gemini" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AppError("GEMINI_API_KEY is not set.", 500);
    }
    void this.fetchImpl;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    const interaction = await ai.interactions.create(buildGeminiGenerateBody(request));
    const image = extractGeminiImage(interaction);
    const { width, height } = await sharp(image.bytes).metadata();
    if (!width || !height || width < 1700 || Math.abs(width / height - 0.75) > 0.01) {
      throw new AppError("The image service returned an unexpected image size.", 502);
    }
    return {
      mimeType: image.mimeType,
      bytes: image.bytes,
      provider: "gemini",
      model: previewModel(),
    };
  }
}
