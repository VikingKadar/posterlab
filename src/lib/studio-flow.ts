import { scenes, type Group } from "@/lib/studio-catalog";
import { PRODUCT } from "@/lib/product";

export const collections = [
  { group: "pets", path: "for-pets", label: "Pets", name: "Pet portraits", title: "That face you know by heart.", lead: "From the tilt of an ear to the look that gets a treat. Choose a style for your dog or cat.", hero: "D1" },
  { group: "men", path: "for-men", label: "For him", name: "Portraits of him", title: "A portrait as personal as his stories.", lead: "On the lake, at the grill or on his throne. Pick the scene that feels most like him.", hero: "M2" },
  { group: "memorial", path: "pet-memorial-portrait", label: "In memory", name: "Pet memorials", title: "A familiar face, close by.", lead: "A quiet way to remember a companion. Choose a setting that brings back a favorite moment.", hero: "C1" },
] as const;
export type Collection = (typeof collections)[number];
export type Step = "gallery" | "photo" | "preview" | "checkout" | "thanks";
export const labels: Record<Step, string> = {
  gallery: "Style", photo: "Photo", preview: "Preview", checkout: "Checkout", thanks: "Complete",
};

export function destination(hash: string, group: Group, ready: boolean, completed: boolean) {
  const match = /^#([DMC][1-5])\/(photo|preview|checkout|thanks)$/.exec(hash);
  const scene = scenes.find(s => s.id === match?.[1] && s.group === group);
  if (!scene || !match) return { step: "gallery" as Step, scene: undefined };
  let step = match[2] as Step;
  if (!ready) step = "photo";
  if (step === "thanks" && !completed) step = "preview";
  return { scene, step };
}

export function fileIssue(file: Pick<File, "type" | "size">) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Choose a JPG, PNG or WebP photo.";
  if (!file.size || file.size > PRODUCT.maxUploadBytes) return "Choose a photo up to 4 MB.";
  return "";
}

export const price = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});
export const usd = (cents: number) => price.format(cents / 100);
