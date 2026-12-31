import { AppError } from "@/lib/errors";
import { sceneForStyle } from "@/lib/collections";

export function validatePhotoPermission(styleId: string, data: FormData) {
  const scene = sceneForStyle(styleId);
  if (!scene) throw new AppError("Choose a portrait style.");
  if (data.get("permission") !== "yes") throw new AppError("Confirm you have permission to use this photo.");
  if (scene.group === "men" && data.get("adult") !== "yes") {
    throw new AppError("Confirm the person in the photo is an adult.");
  }
}
