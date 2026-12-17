import { AppError } from "@/lib/errors";
import { consumeGenerationBudget, getRateLimitStore } from "@/lib/rate-limit";
import type { GenerationRequest, GenerationResult, ImageProvider } from "@/lib/providers/types";

const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";

export function previewModel(): string {
  return process.env.GEMINI_PREVIEW_MODEL || "gemini-nano-banana-2.1";
}

export function printModel(): string {
  return process.env.GEMINI_PRINT_MODEL || "gemini-nano-banana-2.1";
}

export function geminiGenerateUrl(model: string, base = process.env.GEMINI_API_BASE || DEFAULT_BASE): string {
  return `${base.replace(/\/$/, "")}/models/${encodeURIComponent(model)}:generateContent`;
}

/**
 * Gemini generateContent body for Nano Banana image models.
 * Model ids and imageSize values follow the image-generation docs read 17 Dec 2026.
 */
export function buildGeminiGenerateBody(request: GenerationRequest): {
  contents: { role: string; parts: unknown[] }[];
  generationConfig: {
    responseModalities: string[];
    imageConfig: { aspectRatio: string; imageSize: "1K" | "4K" };
  };
} {
  return {
    contents: [
      {
        role: "user",
        parts: [
          { text: request.prompt },
          ...request.images.map((image) => ({
            inline_data: {
              mime_type: image.mimeType,
              data: image.bytes.toString("base64"),
            },
          })),
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE"],
      imageConfig: {
        aspectRatio: "3:4",
        imageSize: request.imageSize,
      },
    },
  };
}

export function extractGeminiImage(payload: unknown): { mimeType: string; bytes: Buffer } {
  if (!payload || typeof payload !== "object") {
    throw new AppError("The image service returned an empty response.", 502);
  }
  const record = payload as {
    promptFeedback?: { blockReason?: string };
    error?: { message?: string };
    candidates?: { content?: { parts?: unknown[] } }[];
  };
  if (record.promptFeedback?.blockReason) {
    throw new AppError("The image model declined this photo. Try a different picture.", 422);
  }
  if (record.error?.message) {
    throw new AppError("The image service rejected the request.", 502);
  }
  const parts = record.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    const entry = part as {
      inlineData?: { mimeType?: string; data?: string };
      inline_data?: { mime_type?: string; data?: string };
    };
    const inline = entry.inlineData ?? entry.inline_data;
    const data = inline && "data" in inline ? inline.data : undefined;
    if (!inline || typeof data !== "string" || data.length === 0) continue;
    const mimeType =
      ("mimeType" in inline && inline.mimeType) ||
      ("mime_type" in inline && inline.mime_type) ||
      "image/png";
    return { mimeType, bytes: Buffer.from(data, "base64") };
  }
  throw new AppError("The image service did not return an image.", 502);
}

export class GeminiImageProvider implements ImageProvider {
  readonly name = "gemini" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AppError("GEMINI_API_KEY is not set.", 500);
    }
    const cap = Number(process.env.GEMINI_DAILY_GENERATION_CAP || 40);
    await consumeGenerationBudget(getRateLimitStore(), Number.isFinite(cap) && cap > 0 ? cap : 40);

    const model = request.imageSize === "4K" ? printModel() : previewModel();
    const timeoutMs = request.imageSize === "4K" ? 180_000 : 70_000;
    const response = await this.fetchImpl(geminiGenerateUrl(model), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(buildGeminiGenerateBody(request)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new AppError(`The image service failed (${response.status}).`, 502);
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new AppError("The image service returned an unreadable response.", 502);
    }
    const image = extractGeminiImage(payload);
    return {
      mimeType: image.mimeType,
      bytes: image.bytes,
      provider: "gemini",
      model,
    };
  }
}
