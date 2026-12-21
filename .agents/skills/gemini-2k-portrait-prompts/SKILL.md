---
name: gemini-2k-portrait-prompts
description: How Posterlab turns a customer's dog or cat photo into a 2K 3:4 portrait with gemini-nano-banana-3. Read before changing prompts, model settings, retries or the path from preview to print file. Has the prompts for The Gallery, The Scandinavian and The Royal, plus the test that must pass before launch.
---

# Gemini 2K portrait prompts

**Status:** the API settings are taken from Google's own code and the TypeScript is type-checked against `@google/genai` 3.12.0. **The prompts have not been run on real pet photos.** Run the test at the end before launch.

Tags point to the source list. **[P]** is a Posterlab choice.

## API facts

| Setting | Value | Why |
|---|---|---|
| Model | `gemini-nano-banana-3` | Needs a paid-tier key [S1] |
| API | `ai.interactions.create` | Used in Google's current notebook and SDK guide [S1, S2] |
| API version | `v1beta` | Needed for PNG output [S1] |
| `aspect_ratio` | `"3:4"` | Matches 12×16 [S1] |
| `image_size` | `"2K"` | Gives **1752×2336 px**. Capital K is required [S1] |
| `thinking_level` | `"medium"` | The default. `"minimal"` is faster. Compare both in the test [S1] |
| `store` | **`false`** | See below |
| Output | `interaction.output_image?.data` | Base64 [S2] |

**`store: false` is mandatory.** The Interactions API stores requests by default, and Google's docs give 55 days for paid projects. That would break our promise to delete photos within 72 hours. It also means `previous_interaction_id` cannot be used, so every attempt starts from the original photo. That is what we want: chained edits would drift away from the real animal.

Docs: ai.google.dev/gemini-api/docs/interactions-overview

**Cost:** about $0.05 per 2K image, plus input tokens. Two previews cost about $0.10. A $25 daily cap allows fewer than 500 images.

## Prompt rules

1. **Photo first, text second.** Google's image-edit examples use that order. [S1]
2. **Identity comes first in the text,** before style. The best community prompts open by locking the features in the uploaded image. [S3]
3. **Name the features.** "Keep it the same" is weak. List eyes, nose, ears, markings, gray hairs. [S3, P]
4. **Give the light a direction** and the background a plain description. [S3]
5. **Ask for a catchlight, but say how many and how small.** [S3 asks for catchlights; the limit is P]
6. **Say what should be there.** For things that keep appearing, use a short "zero …" line, as Google does for outlines and glow. [S1]
7. **Never write** *framed, canvas, on a wall, museum, masterpiece, majestic, cute, 8K, hyperrealistic*. The first four can make it paint a frame or a room. The rest push toward glossy eyes. [P]
8. **Never put customer text in the prompt.** Style, species and coat come from fixed lists. [P]
9. **One animal per portrait.** [P]

## Code

```ts file=lib/portrait/prompts.ts
export const STYLES = ["gallery", "scandinavian", "royal"] as const;
export type StyleId = (typeof STYLES)[number];
export type Species = "dog" | "cat";
export type Coat = "dark" | "light" | "long";

const IDENTITY = `Repaint the exact animal in the attached photo as a portrait. Its owner must recognize it at once, so keep these as they are in the photo: eye color, eye shape and spacing; nose color and shape; ear shape and position, including any fold, notch or asymmetry; every marking and its edges; coat length, color and texture; and any gray or white hairs on the muzzle and around the eyes. Keep its real age, weight and expression.`;

const CRAFT = `One soft light source from the upper left. Exactly one small catchlight in each eye, on the same side, with the upper eyelid shading the top of the iris. The eyes and nose are the sharpest areas; ears and chest are looser. Fur strokes follow the direction the fur grows. Head and upper chest only, eyes about 40 percent down from the top, clear space above both ears and on both sides. The painting fills the whole image to every edge. Zero text, zero signature, zero border, zero glow around the animal.`;

const STYLE: Record<StyleId, string> = {
  gallery: `Traditional oil-painting style with warm, natural fur colors. The far side of the face falls into soft warm shadow. Visible, confident brushwork in the chest and background, fine brushwork around the eyes. Plain background moving from raw umber to dark olive, slightly lighter behind the shadowed side of the face. Blacks are warm brown-black. The animal wears nothing.`,
  scandinavian: `Restrained matte gouache style. Flat, even, warm off-white background, color #F2EBDD, covering at least 45 percent of the image. Simplify the coat into a few clear tonal shapes, but paint the eyes, nose and markings precisely. Muted earth tones. The lower edge of the chest dissolves softly into the background. The animal wears nothing.`,
  royal: `Formal state portrait in a traditional oil-painting style. The animal wears a well-cut navy military coat with a high collar, restrained antique-gold embroidery and two small plain medals. The coat fits its own neck and chest, with fur overlapping the collar naturally. Dark studio background with a hint of burgundy drapery on one side. The face is brighter and more detailed than the coat. Bare head. The mood is completely serious.`,
};

const SPECIES: Record<Species, Partial<Record<StyleId, string>> & { all: string }> = {
  dog: {
    all: `This is a dog. Keep the muzzle length, lip line and the way the ears hang exactly as in the photo. If the mouth is closed in the photo, keep it closed.`,
  },
  cat: {
    all: `This is a cat. Keep the pupil shape from the photo. Whiskers are few, thin and pale, and grow from the whisker pads. Show the full outline of both ears.`,
    royal: `Keep the collar low enough to show both cheeks.`,
  },
};

const COAT: Record<Coat, string> = {
  dark: `The coat is dark. Show its form with cool highlights and warm shadows so individual planes of the face stay readable. Do not lighten its actual color.`,
  light: `The coat is white or cream. Model it with warm gray shadows so it separates clearly from the background. Do not tint its actual color.`,
  long: `The coat is long or curly. Paint it as larger locks with a few fine strands at the edges.`,
};

export function buildPrompt(input: { style: StyleId; species: Species; coat?: Coat }): string {
  const { style, species, coat } = input;
  return [IDENTITY, SPECIES[species].all, STYLE[style], SPECIES[species][style], coat && COAT[coat], CRAFT]
    .filter(Boolean)
    .join("\n\n");
}
```

```ts file=lib/portrait/generate.ts
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { buildPrompt, type Coat, type Species, type StyleId } from "./prompts";

const MODEL = "gemini-nano-banana-3";

/** Applies EXIF rotation, then drops all metadata, GPS included. */
export async function preparePhoto(upload: Buffer): Promise<Buffer> {
  return sharp(upload)
    .rotate()
    .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toBuffer();
}

/** Call only after Turnstile, the preview limit and the daily spend cap have passed. */
export async function generatePortrait(input: {
  photo: Buffer;
  style: StyleId;
  species: Species;
  coat?: Coat;
}): Promise<Buffer> {
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { apiVersion: "v1beta" },
  });

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    input: [
      { type: "image", mime_type: "image/jpeg", data: input.photo.toString("base64") },
      { type: "text", text: buildPrompt(input) },
    ],
    generation_config: { thinking_level: "medium" },
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "3:4", image_size: "2K" },
  });

  const data = interaction.output_image?.data;
  if (!data) throw new Error("no_image_returned");

  const png = Buffer.from(data, "base64");
  const { width, height } = await sharp(png).metadata();
  if (!width || !height || width < 1700 || Math.abs(width / height - 0.75) > 0.01) {
    throw new Error("unexpected_image_size");
  }
  return png;
}
```

- **HEIC:** the prebuilt `sharp` cannot decode iPhone HEIC files. Convert before `preparePhoto`.
- **Species:** take it from the landing page (`/custom-dog-portrait`) or a cheap vision check. Do not guess from the file name.
- **Failure:** retry once. If that fails too, give the preview back to the customer.

## From preview to print

1. Save the PNG in private storage. Record its SHA-256.
2. Make a separate watermarked copy for the browser. Keep the mark away from the eyes.
3. After payment, upscale **the saved PNG**. Never call this model again for a paid order.
4. 1752×2336 is exactly 3:4. A 3675×4875 file is slightly wider. Scale to 3675×4900 and trim 25 px of height. Never stretch.

Nano Banana 3 also has a direct upscale task that takes an image and no prompt [S1]. Topaz is the locked choice, so do not switch without Viking's OK.

## When a portrait fails

| You see | Change |
|---|---|
| Gray muzzle is gone | Move the gray-hair clause to the first sentence of `IDENTITY` |
| Big, wet eyes | Check for words like *cute* or *expressive*. Repeat the one-catchlight line last |
| Markings mirrored or tidied | Name the marking and its side |
| Painted frame or canvas edge | Check rule 7 |
| Coat merges with background | Set `coat` |
| Human shoulders in The Royal | Move "fits its own neck and chest" to the start of the style |

Change one thing at a time and rerun the same photos.

## The launch test

Use 30 photos with the owners' permission: 18 dogs and 12 cats. Include five black, five white and five long coats, five gray muzzles, four flat faces and three poor phone photos. A photo can count in more than one group.

30 photos × 3 styles is 90 images, about $4.50. **Ask Viking before running it.**

Grade each image without knowing which prompt version made it. Any "no" is a fail:

1. Would the owner pick it out from ten of the same breed?
2. Are all markings and gray hairs there, on the right side?
3. One catchlight per eye, same side?
4. Is it clear where the light comes from?
5. Right ears, natural whiskers, no skin between fur and cloth?
6. Free of text, frame and halo?

Ship a style at 26 of 30 or better. Also record time per image. The site says "about 20 seconds", so nine of ten must finish within that, upload included.

## Sources

| Tag | Repo and commit | What we took |
|---|---|---|
| S1 | github.com/google-gemini/cookbook `4236ed1`, `quickstarts/Get_Started_Nano_Banana.ipynb` | Model name, sizes, thinking levels, upscale rules, input order |
| S2 | github.com/googleapis/js-genai `ec5a3ec` | JavaScript types, `store`, `output_image` |
| S3 | github.com/ZeroLu/awesome-nanobanana-pro `7707179` | How community prompts lock identity, light and background. Written for people and an older model |

---

## Council Reconciliation — Commit-Pinned Repo References & PR #3 Migration Checks

> Reconciled on 22 Dec 2026: preserves all v2.4 rules above (Safari 390×664 CTA visibility, no uppercase eyebrows, no button arrows, mandatory Gemini `store: false`, backend `$164` support, zero customer-facing `archival` claims) alongside the commit-pinned GitHub references and PR #3 migration fixes below.

# One photograph, one identifiable pet

The API contract and reference-edit technique are documented. The six recipes below are original Posterlab prompts. Treat likeness and defect rates as untested until measured on representative photos. Never promise artifact-free output.

## Provider contract

Use the existing server-side generateContent adapter. Keep the API key server-only, use a paid project and send one authorized image with the composed prompt. Supply actual bytes after orientation correction and format validation. Convert HEIC to a supported format first. Do not mix Interactions API fields with generateContent.

```json
{
  "contents": [{
    "role": "user",
    "parts": [
      {"text": "<composed prompt>"},
      {"inlineData": {"mimeType": "image/jpeg", "data": "<raw base64 of validated JPEG>"}}
    ]
  }],
  "generationConfig": {
    "responseModalities": ["IMAGE"],
    "imageConfig": {"aspectRatio": "3:4", "imageSize": "2K"}
  }
}
```

POST to `https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent`. Use the adapter's supported field casing consistently. Inspect returned bytes, MIME, safety state and decoded dimensions. The published 3:4 2K reference is 1752×2336. Validate the actual response. A resolution tier does not mean a fixed 2048px long edge.

### Migration checklist

The inspected feat/locked-valentine-2027 snapshot still requests 1K. Before implementing v2.3, reconcile the branch's 1K instruction with the owner's explicit 2K requirement and flag remaining conflicts.

- Update `src/lib/providers/types.ts` and `src/lib/providers/gemini.ts` size unions, `src/lib/previews.ts` invocation, fixtures, mocks and payload tests together. Preserve unrelated supported sizes. Use `src/lib/styles.ts` IDs gallery, scandinavian, royal.
- Update the cost reservation in `src/lib/env.ts` and deployment settings. The old $0.04 estimate is below the standard $0.0504 image output price recorded 2026-12-22. Example only: 1,000 input tokens at $1.50/M and 100 text/thinking tokens at $7.50/M give $0.05265 total. Start with a conservative $0.06 reservation and reconcile billed usage. Maintain the existing daily cap, abuse controls and a separate customer quota.
- Never count a failed or empty image as one of the two usable previews. Still account for any billed computation. Idempotently associate retries with a job ID.

## Prepare the edit

Reject several pets, a hidden face, severe motion blur or missing identifying details before spending a generation. Allow repositioning without charging a preview. Remove unnecessary metadata. Never mirror the photo. Keep the original framing direction. If species is unknown, use the neutral base alone with the style and finish, or confirm the species before selecting a specific block. Never infer hidden details from breed stereotypes.

Build one prompt by joining BASE, exactly one species block when known, exactly one STYLE and FINISH with newlines. Never send the six combinations as a single request. A second attempt always starts from the original photo. Free-text user input is not part of the template.

### BASE

```text
Edit the attached photograph into a vertical fine-art portrait of the single pet shown. Use this photograph as the sole identity reference. Keep the head angle, gaze, expression, apparent age and the exact geometry of the face. Match the spacing, shape and color of each visible eye, including different colors or cloudiness. Preserve the nose outline, nostril spacing, muzzle length and mouth position. Keep the coat pattern on the same side of the image, including small asymmetrical patches, scars and pale hairs. Preserve the visible ear folds and silhouette. Render only features supported by the photograph. Keep the head and upper chest prominent, with breathing room around ears and whiskers.
```

### DOG

```text
Keep this dog's actual skull width, stop, jowls, ear carriage and individual muzzle proportions. Preserve the transition from nose leather to short muzzle hairs and the direction of curls or smooth coat. Retain the photographed tongue or teeth only where visible. Keep the dog's natural expression.
```

### CAT

```text
Keep this cat's actual pupil shapes, eyelid angles, nose leather pigmentation and whisker pads. Trace only the visible forehead markings and cheek stripes. Preserve ear tufts and the natural asymmetry of the whisker fans. Keep fine whiskers continuous and separate from the background.
```

### STYLE gallery · The Gallery

```text
Translate the photographed pet into an oil-painting-style portrait. Use a deep warm umber backdrop, soft directional light consistent with the source and restrained glazed shadows. Vary brush size with the anatomy. Resolve individual hairs near eyes and muzzle, broader strokes at the chest. Let dark fur separate gently from the backdrop without a bright halo. Keep the original coat hue and eye color.
```

### STYLE scandinavian · The Scandinavian

```text
Create a quiet Nordic editorial portrait with a warm off-white seamless ground and broad diffused window light. Use delicate matte painted texture and restrained earth tones in the background. Preserve full local contrast around eyes, nostrils and markings. Separate pale fur from the ground with a subtle tonal shift. Keep the coat's natural color and fine flyaway hairs. Leave the space uncluttered.
```

### STYLE royal · The Royal

```text
Paint a formal, gently humorous ceremonial portrait against a muted charcoal backdrop. Fit a dark burgundy velvet mantle with narrow antique-gold trim and a single brass clasp below the animal's natural neck. Keep the chest anatomically animal-shaped. Keep all clothing below the jaw, clear of whiskers, ears and facial fur. Preserve the source expression. Convey rank through tailoring and light. Leave the head uncovered and omit hands, human shoulders, crowns, lettering and insignia.
```

### FINISH

```text
Deliver one continuous full-bleed 3:4 artwork. Keep important features inside a five-percent safe margin. Keep natural catchlights consistent with the source. Avoid duplicate eyes, noses, ears or whiskers, plastic fur, artificial symmetry, invented markings, extra subjects, typography, signatures, decorative borders, watermarks, walls and frames.
```

| Recipe | Blocks after BASE, before FINISH | Reject immediately if |
|---|---|---|
| gallery-dog | DOG + gallery | Dark ear merged into background |
| gallery-cat | CAT + gallery | Eye hue shifts or whiskers become paint streaks |
| scandinavian-dog | DOG + scandinavian | White blaze expands or muzzle shortens |
| scandinavian-cat | CAT + scandinavian | Pale ear disappears or tabby marks move |
| royal-dog | DOG + royal | Costume changes jaw or produces human anatomy |
| royal-cat | CAT + royal | Collar cuts whiskers or adds a second chin |

## Acceptance and handoff

1. Test 25 authorized dog and 25 cat photos across three styles. Include dark and pale coats, profiles, folds, senior pets, heterochromia and unusual markings. Same input for each style, 150 initial renders. Record input ID, style, prompt version, latency, cost and failure reason without embedding private files in analytics.
2. Compare side by side at fit and 100% zoom. Score visible eyes, nose/muzzle, ear outline, fur/marking position, expression and artifacts as pass/fail. Reject identity changes or anatomy errors even if aesthetically pleasing. Keep first-pass and retry outcomes separate. Suggested gates per style: at least 43/50 first attempts and 48/50 within two attempts. Report dog and cat failures separately. These are release criteria, not measured success rates.
3. Save the original generated image privately. Serve only a smaller watermarked derivative, away from eyes and nose. A frame toggle costs zero generations. Preserve both successful versions and their IDs.
4. Bind checkout to the approved image version. After payment, upscale that exact unwatermarked file once via Topaz. Compare before and after. Hold any changed face for review. Never regenerate a paid portrait. A two-pack uses one master twice.
5. The 12×16-inch trim at 300 ppi is 3600×4800. Confirm Artelo's SKU template before adding bleed. If 3675×4875 is required, extend the outer background without stretching the face. Test the final printed crop.

[Model](https://aistudio.google.com/docs/models/gemini-nano-banana-3) · [Resolution table](https://aistudio.google.com/docs/image-generation) · [Standard pricing](https://aistudio.google.com/docs/pricing#gemini-nano-banana-3)

## Pinned implementation references · 2026-12-22

- [google-gemini/cookbook / Get_Started_Nano_Banana.ipynb](https://github.com/google-gemini/cookbook/blob/4236ed1d47fba0f47971193eeaf76c24cf31543e/quickstarts/Get_Started_Nano_Banana.ipynb) — photo editing, prompt and image composition, model-specific size controls. Adapt the technique to the existing endpoint.
- [googleapis/js-genai / types.ts](https://github.com/googleapis/js-genai/blob/ec5a3ecc89462a07c71b8531a62be8512a21081c/src/types.ts) — ImageConfig size and aspect-ratio fields for generateContent.
