import siteCopy from "@/content/site-copy.en-US.json";

export const STYLE_IDS = ["gallery", "scandinavian", "royal"] as const;
export type StyleId = (typeof STYLE_IDS)[number];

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

const STYLE_DETAILS: Record<StyleId, { swatch: StyleSwatch; prompt: string }> = {
  gallery: {
    swatch: { from: "#261C18", to: "#5A3A2C", accent: "#B08D57" },
    prompt:
      "Create a classic museum-quality oil painting portrait of the pet in the uploaded photo, in the style of an old-master portrait. Preserve the pet's exact identity: face shape, eye colour, nose, ears, fur markings, fur colour and expression. Warm, deep, dark background with soft chiaroscuro light and subtle glazing. The pet is centred and regal, with natural fur texture and painterly brushwork. Portrait orientation 3:4. No text, no border, no frame, no watermark.",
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

function buildStyle(id: StyleId): Style {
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

export function getStyle(id: string): Style | undefined {
  return STYLES.find((style) => style.id === id);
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
  return typeof value === "string" && (STYLE_IDS as readonly string[]).includes(value);
}
