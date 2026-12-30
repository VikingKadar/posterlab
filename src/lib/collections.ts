import { scenes, type Scene } from "@/lib/studio-catalog";
import { collections } from "@/lib/studio-flow";

const legacyIds: Record<string, string> = { D1: "gallery", D2: "royal", D3: "scandinavian" };

export function styleForScene(scene: Scene) {
  return legacyIds[scene.id] ?? scene.id;
}

// Keep the landing, style picker and local example upload on the same portrait.
export function exampleForScene(scene: Scene) {
  const id = legacyIds[scene.id];
  return id ? `/images/sample-${id}.webp` : undefined;
}

export function sceneForStyle(styleId: string) {
  return scenes.find(scene => styleForScene(scene) === styleId);
}

export const storefrontCollections = collections.map(collection => ({
  ...collection,
  href: "/" + collection.path,
  styles: scenes.filter(s => s.group === collection.group),
}));

export type StorefrontCollection = (typeof storefrontCollections)[number];

export function getCollectionForStyle(styleId: string) {
  const scene = sceneForStyle(styleId);
  return storefrontCollections.find(c => c.group === scene?.group) ?? storefrontCollections[0]!;
}

export function createHref(scene: Scene, offerSlug?: string) {
  const params = new URLSearchParams({ style: styleForScene(scene) });
  if (offerSlug) params.set("offer", offerSlug);
  return "/create?" + params.toString();
}
