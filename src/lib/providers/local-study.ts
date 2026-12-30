import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { readInscription, type Caption } from "@/lib/inscription";
import type { GenerationResult } from "@/lib/providers/types";
import type { StyleId } from "@/lib/styles";

export const LOCAL_STUDY = "local-photo-study";
const width = 1752;
const height = 2336;

/** Photograph only. Color grading and edge light are not substitutes for generated scenes. */
type Grade = {
  brightness: number;
  saturation: number;
  edge: string;
  opacity: number;
};

const grades: Record<StyleId, Grade> = {
  gallery:      { brightness: 1.01, saturation: 0.88, edge: "#281911", opacity: 0.69 },
  royal:        { brightness: 0.99, saturation: 1.16, edge: "#451329", opacity: 0.72 },
  scandinavian: { brightness: 1.09, saturation: 0.75, edge: "#f7f1e7", opacity: 0.58 },
  D4:           { brightness: 1.08, saturation: 0.97, edge: "#fffaf1", opacity: 0.94 },
  D5:           { brightness: 1.04, saturation: 1.12, edge: "#ae683a", opacity: 0.46 },
  M1:           { brightness: 0.98, saturation: 0.87, edge: "#2b192b", opacity: 0.84 },
  M2:           { brightness: 1.02, saturation: 0.77, edge: "#144551", opacity: 0.54 },
  M3:           { brightness: 1.07, saturation: 1.11, edge: "#8a986e", opacity: 0.44 },
  M4:           { brightness: 1.01, saturation: 1.04, edge: "#713221", opacity: 0.67 },
  M5:           { brightness: 1.03, saturation: 0.48, edge: "#203751", opacity: 0.65 },
  C1:           { brightness: 1.05, saturation: 0.95, edge: "#e5aa50", opacity: 0.58 },
  C2:           { brightness: 1.07, saturation: 0.61, edge: "#ede1bd", opacity: 0.66 },
  C3:           { brightness: 1.08, saturation: 0.42, edge: "#ebf1fa", opacity: 0.84 },
  C4:           { brightness: 0.96, saturation: 0.78, edge: "#10254c", opacity: 0.92 },
  C5:           { brightness: 1.02, saturation: 0.66, edge: "#422915", opacity: 0.56 },
};

export function memorialCaption(name = "", years = ""): Caption | null {
  const result = readInscription(name, years);
  if ("field" in result) throw new AppError(result.message);
  return result.value;
}

// Bake the dedication into the pixels, never into job fields, file names or model prompts.
export async function addDedication(photo: Buffer, caption: Caption): Promise<Buffer> {
  const name = caption.name.replaceAll("&", "&amp;");
  const size = Math.min(116, Math.floor(1420 / Math.max(1, Array.from(caption.name).length)));
  const plate = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="360">
    <rect width="100%" height="100%" fill="#2c1c14" fill-opacity="0.90"/>
    <path d="M600 38 H1152" stroke="#d3b28a" stroke-width="3"/>
    <g fill="#fff6e8" text-anchor="middle">
      <text x="876" y="${caption.years ? 178 : 220}" font-family="Georgia, serif" font-style="italic" font-size="${size}">${name}</text>
      <text x="876" y="${name ? 286 : 218}" font-family="Arial, sans-serif" font-size="66" letter-spacing="9">${caption.years}</text>
    </g>
  </svg>`;
  return sharp(photo).resize(width, height, { fit: "cover" })
    .composite([{ input: Buffer.from(plate), gravity: "south" }])
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
}

export async function localStudy(photo: Buffer, id: StyleId): Promise<GenerationResult> {
  const { brightness, saturation, edge, opacity } = grades[id];
  const wash = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <radialGradient id="light" cx="48%" cy="42%" r="65%">
        <stop offset="24%" stop-color="${edge}" stop-opacity="0"/>
        <stop offset="100%" stop-color="${edge}" stop-opacity="${opacity}"/>
      </radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#light)"/>
  </svg>`;
  const bytes = await sharp(photo).resize(width, height, { fit: "cover" })
    .modulate({ brightness, saturation })
    .composite([{ input: Buffer.from(wash) }])
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer();
  return { bytes, provider: "mock", model: LOCAL_STUDY, mimeType: "image/jpeg" };
}
