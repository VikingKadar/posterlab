import siteCopy from "../../content/site-copy.json";
import { flowsEnabled } from "@/lib/flows-mode";
import { scenes } from "@/lib/studio-catalog";

export const STYLE_IDS = ["gallery", "scandinavian", "royal"] as const;
type StandardId = (typeof STYLE_IDS)[number];
const LOCAL_IDS = ["D4", "D5", "M1", "M2", "M3", "M4", "M5", "C1", "C2", "C3", "C4", "C5"] as const;
export type StyleId = StandardId | (typeof LOCAL_IDS)[number];

export type StyleSwatch = {
  from: string;
  to: string;
  accent: string;
};

export type Style = {
  id: StyleId;
  name: string;
  tagline: string;
  description: string;
  bestFor: string;
  swatch: StyleSwatch;
  prompt: string;
};

export type PublicStyle = Omit<Style, "prompt">;

const STYLE_DETAILS: Record<StandardId, { swatch: StyleSwatch; prompt: string }> = {
  gallery: {
    swatch: { from: "#261C18", to: "#5A3A2C", accent: "#B08D57" },
    prompt:
      "Create a classical oil-painting style portrait of the pet in the uploaded photo. Preserve the pet's exact identity: face shape, eye colour, nose, ears, fur markings, fur colour and expression. Warm, deep, dark background with soft window light and natural fur colours. The pet is centred, with natural fur texture and painterly brushwork. Portrait orientation 3:4. No text, no border, no frame, no watermark.",
  },
  scandinavian: {
    swatch: { from: "#F2EFE9", to: "#D9CBB5", accent: "#8D6F52" },
    prompt:
      "Create a warm, minimalist Scandinavian gallery portrait of the pet in the uploaded photo. Preserve the pet's exact identity: face shape, eye colour, nose, ears, fur markings, fur colour and expression. Bright, warm-white background with a soft natural window light, gentle muted earthy tones, clean and calm composition, fine editorial photography with subtle painterly softness. Portrait orientation 3:4. No text, no border, no frame, no watermark.",
  },
  royal: {
    swatch: { from: "#3B1420", to: "#1C1C1C", accent: "#C9A45C" },
    prompt:
      "Create a stately aristocratic portrait of the pet in the uploaded photo wearing a formal ceremonial uniform: a structured dark navy or burgundy military-style coat with gold buttons, epaulettes, sash and medals. Preserve the pet's exact identity: face shape, eye colour, nose, ears, fur markings, fur colour and expression. Dignified, mildly humorous, classical oil-painting style with dramatic portrait lighting and a dark neutral backdrop. Portrait orientation 3:4. No text, no border, no frame, no watermark.",
  },
};

const copyItems = siteCopy.styles.items as {
  id: string;
  name: string;
  tagline: string;
  description: string;
  best_for: string;
}[];

function buildStyle(id: StandardId): Style {
  const item = copyItems.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Missing approved copy for style ${id}`);
  return {
    id,
    name: item.name,
    tagline: item.tagline,
    description: item.description,
    bestFor: item.best_for,
    ...STYLE_DETAILS[id],
  };
}

/** Exactly three styles, in the locked order. */
export const STYLES: readonly Style[] = STYLE_IDS.map(buildStyle);

// Never offer these photographic studies to a real image generator or its public catalog.
const LOCAL_STYLES: readonly Style[] = LOCAL_IDS.map(id => {
  const scene = scenes.find(item => item.id === id);
  if (!scene) throw new Error(`Missing local scene ${id}`);
  return {
    id, name: scene.name, tagline: scene.blurb, description: scene.blurb, bestFor: scene.photoTip,
    swatch: STYLE_DETAILS[scene.group === "memorial" ? "scandinavian" : "gallery"].swatch,
    prompt: "",
  };
});

export function getStyle(id: string): Style | undefined {
  return STYLES.find(style => style.id === id) ??
    (flowsEnabled() ? LOCAL_STYLES.find(style => style.id === id) : undefined);
}

export function publicStyles(): PublicStyle[] {
  return STYLES.map((style) => ({
    id: style.id,
    name: style.name,
    tagline: style.tagline,
    description: style.description,
    bestFor: style.bestFor,
    swatch: style.swatch,
  }));
}

export function isStyleId(value: unknown): value is StyleId {
  return typeof value === "string" && Boolean(getStyle(value));
}
