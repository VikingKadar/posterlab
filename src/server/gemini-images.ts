import { GoogleGenAI } from "@google/genai";
import { buildPortraitPrompt, LIKENESS_CHECK_PROMPT, likenessPasses, PHOTO_CHECK_PROMPT, type LikenessCheck, type PetProfile, type PhotoCheck, type StyleId } from "./portrait-prompts";

export const IMAGE_MODEL = "gemini-nano-banana-3";
export const VISION_MODEL = "gemini-3.5-flash-lite";

const str = { type: "string" } as const;
const bool = { type: "boolean" } as const;
const num = { type: "number" } as const;
const list = { type: "array", items: str } as const;
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties) });

export const PHOTO_CHECK_SCHEMA = object({
  animal_count: { type: "integer" }, main_species: { type: "string", enum: ["dog", "cat", "other", "none"] },
  face_visible: bool, eyes_in_focus: bool, main_face_fraction: num, heavy_obstruction: bool, people_visible: bool, unsafe_or_injured: bool,
  profile: object({
    species: { type: "string", enum: ["dog", "cat"] }, coat: str, eyes: str, ears: str, muzzle_nose: str, markings: list,
    whiskers_visible: bool, accessories: list, head_pose: str,
    lighting_problem: { type: "string", enum: ["none", "dark", "backlit", "overexposed", "color_cast"] },
  }),
});
export const LIKENESS_SCHEMA = object({
  eyes: { type: "integer" }, face_shape: { type: "integer" }, ears: { type: "integer" }, coat_color: { type: "integer" }, markings: { type: "integer" },
  hard_defects: list, fix: str,
});

type Client = Pick<GoogleGenAI, "interactions">;
const img = (b: Buffer) => ({ type: "image" as const, mime_type: "image/jpeg", data: b.toString("base64") });

async function askJson<T>(ai: Client, prompt: string, images: Buffer[], schema: object): Promise<T> {
  const r = await ai.interactions.create({
    model: VISION_MODEL, store: false,
    input: [{ type: "text", text: prompt }, ...images.map(img)],
    response_format: { type: "text", mime_type: "application/json", schema },
  });
  if (!r.output_text) throw new Error("GEMINI_NO_JSON");
  return JSON.parse(r.output_text) as T;
}

export const checkPhoto = (ai: Client, photo: Buffer) => askJson<PhotoCheck>(ai, PHOTO_CHECK_PROMPT, [photo], PHOTO_CHECK_SCHEMA);
export const checkLikeness = (ai: Client, photo: Buffer, portrait: Buffer) => askJson<LikenessCheck>(ai, LIKENESS_CHECK_PROMPT, [photo, portrait], LIKENESS_SCHEMA);

export async function paint(ai: Client, photo: Buffer, style: StyleId, pet: PetProfile, retryNote?: string): Promise<Buffer> {
  const r = await ai.interactions.create({
    model: IMAGE_MODEL, store: false, // do not keep customer photos as stored interactions
    input: [{ type: "text", text: buildPortraitPrompt(style, pet, retryNote) }, img(photo)],
    generation_config: { thinking_level: "medium" },
    response_format: { type: "image", aspect_ratio: "3:4", image_size: "2K", mime_type: "image/png" }, // 1752x2336
  });
  const data = r.output_image?.data;
  if (!data) throw new Error("GEMINI_NO_IMAGE");
  return Buffer.from(data, "base64");
}

/** At most two paid paintings per customer preview. The automatic second try is never charged to the visitor's quota. */
export async function paintWithCheck(ai: Client, photo: Buffer, style: StyleId, pet: PetProfile) {
  let best: { image: Buffer; check: LikenessCheck; paid: number } | undefined;
  let note: string | undefined;
  for (let paid = 1; paid <= 2; paid += 1) {
    const image = await paint(ai, photo, style, pet, note);
    const check = await checkLikeness(ai, photo, image);
    if (likenessPasses(check)) return { image, check, paid, passed: true };
    const total = (c: LikenessCheck) => c.eyes * 2 + c.face_shape + c.ears + c.coat_color + c.markings - c.hard_defects.length * 5;
    if (!best || total(check) > total(best.check)) best = { image, check, paid };
    note = check.fix;
  }
  return { ...best!, paid: 2, passed: false };
}
