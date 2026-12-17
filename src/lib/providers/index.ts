import { GeminiImageProvider } from "@/lib/providers/gemini";
import { MockImageProvider } from "@/lib/providers/mock";
import type { ImageProvider } from "@/lib/providers/types";

export function getImageProvider(): ImageProvider {
  if (process.env.GEMINI_API_KEY) return new GeminiImageProvider();
  return new MockImageProvider();
}
