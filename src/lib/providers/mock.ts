import sharp from "sharp";
import type { GenerationRequest, GenerationResult, ImageProvider } from "@/lib/providers/types";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Placeholder portrait. It is not a likeness and must not be described as one.
 * Preview sizing and the watermark are applied by the caller for 2K results.
 */
export class MockImageProvider implements ImageProvider {
  readonly name = "mock" as const;

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    // QA/dev only: lets the trust-building loading screen be observed with the free mock provider.
    const delayMs = Number(process.env.MOCK_PROVIDER_DELAY_MS || 0);
    if (Number.isFinite(delayMs) && delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    const width = request.imageSize === "4K" ? 3504 : 1752;
    const height = request.imageSize === "4K" ? 4672 : 2336;
    const label = escapeXml(request.label);
    const kind = request.imageSize === "4K" ? "Print file sample" : "Preview sample";
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#3c2428"/>
  <rect x="48" y="48" width="${width - 96}" height="${height - 96}" fill="#f6efe4"/>
  <circle cx="${Math.round(width / 2)}" cy="${Math.round(height * 0.38)}" r="${Math.round(width * 0.16)}" fill="#c45c6a"/>
  <rect x="${Math.round(width * 0.28)}" y="${Math.round(height * 0.52)}" width="${Math.round(width * 0.44)}" height="${Math.round(height * 0.22)}" rx="18" fill="#7c1e2b"/>
  <text x="50%" y="${Math.round(height * 0.8)}" text-anchor="middle" font-family="Georgia, serif" font-size="36" fill="#241816">${label}</text>
  <text x="50%" y="${Math.round(height * 0.86)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="#5c4a44">${kind}</text>
  <text x="50%" y="${Math.round(height * 0.91)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#5c4a44">Not a customer photo</text>
</svg>`;
    const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
    return {
      mimeType: "image/png",
      bytes,
      provider: "mock",
      model: "mock-placeholder",
    };
  }
}
