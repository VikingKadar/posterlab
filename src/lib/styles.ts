export type StyleSwatch = {
  from: string;
  to: string;
  accent: string;
};

export type Style = {
  id: string;
  name: string;
  audience: string;
  summary: string;
  uploadHint: string;
  acceptsSecondPhoto: boolean;
  swatch: StyleSwatch;
  /** Fixed prompt sent with the customer's photo. Drafts from the launch plan. */
  prompt: string;
};

export type PublicStyle = Omit<Style, "prompt">;

export const STYLES: readonly Style[] = [
  {
    id: "royal-valentine",
    name: "Royal Valentine",
    audience: "Pets",
    summary: "Your pet as royalty, in velvet and a small crown, with red roses.",
    uploadHint: "A clear photo of one pet works best. Face the camera if you can.",
    acceptsSecondPhoto: false,
    swatch: { from: "#6d1c2e", to: "#1c120e", accent: "#e6c98a" },
    prompt:
      "Transform the pet in the photo into a regal Renaissance royal portrait. Keep the pet's face, fur color, markings and expression exactly recognizable. Dress the pet in an ornate velvet royal robe with gold embroidery and a small jeweled crown. Background: dark oil-painting backdrop with deep red roses and subtle floating hearts. Rich oil painting texture, dramatic Rembrandt lighting, portrait orientation 3:4. No text.",
  },
  {
    id: "watercolor-sweetheart",
    name: "Watercolor Sweetheart",
    audience: "Pets",
    summary: "A soft watercolor of your pet, with a rose crown on cream paper.",
    uploadHint: "A clear photo of one pet works best. Face the camera if you can.",
    acceptsSecondPhoto: false,
    swatch: { from: "#f6d5d8", to: "#f4efe6", accent: "#c45b6a" },
    prompt:
      "Create a soft watercolor portrait of the pet in the photo, keeping its face, fur color and markings exactly recognizable. Add a delicate flower crown of pink and red roses and small watercolor hearts around the pet. Light cream paper background with gentle watercolor splashes in blush and rose tones. Romantic, airy, hand-painted look, portrait orientation 3:4. No text.",
  },
  {
    id: "dad-my-king",
    name: "Dad, My King",
    audience: "Dads",
    summary: "A Renaissance king portrait of dad, dignified and a little playful.",
    uploadHint: "A clear photo of his face works best.",
    acceptsSecondPhoto: false,
    swatch: { from: "#3d2b22", to: "#16110e", accent: "#c6a15b" },
    prompt:
      "Turn the man in the photo into a king in a classical Renaissance oil portrait. Keep his face, hairstyle, facial hair and expression exactly recognizable. Dress him in a royal velvet cloak with fur trim and a gold crown. Background: dark, warm palace interior with subtle red roses. Rich oil painting texture, dignified and slightly humorous tone, portrait orientation 3:4. No text.",
  },
  {
    id: "dog-dad-valentine",
    name: "Dog Dad Valentine",
    audience: "Dads and dogs",
    summary: "Dad and the dog together, in a warm oil-painted living room.",
    uploadHint:
      "A photo that shows both of them works best. You can add a second photo if they were not in the same shot.",
    acceptsSecondPhoto: true,
    swatch: { from: "#8a4b32", to: "#f0d8b4", accent: "#fffaf3" },
    prompt:
      "Create a classic oil painting portrait of the man and the dog in the photo(s) together, keeping both faces exactly recognizable. The man sits in an armchair holding or beside the dog, warm and loving mood. Background: cozy living room with soft light and a few red roses on a side table. Rich oil painting texture, warm tones, portrait orientation 3:4. No text.",
  },
] as const;

export function getStyle(id: string): Style | undefined {
  return STYLES.find((style) => style.id === id);
}

export function publicStyles(): PublicStyle[] {
  return STYLES.map((style) => ({
    id: style.id,
    name: style.name,
    audience: style.audience,
    summary: style.summary,
    uploadHint: style.uploadHint,
    acceptsSecondPhoto: style.acceptsSecondPhoto,
    swatch: style.swatch,
  }));
}
