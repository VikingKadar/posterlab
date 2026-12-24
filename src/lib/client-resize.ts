/**
 * Client-side downscale helpers. Kept dependency-free and pure where possible so
 * the dimension math is unit-testable in Node, while the canvas path is browser-only.
 */

export const CLIENT_MAX_EDGE = 2048;
export const CLIENT_JPEG_QUALITY = 0.9;

/** Scales dimensions to fit within maxEdge on the longest side, never enlarging. */
export function scaleDimensions(width: number, height: number, maxEdge = CLIENT_MAX_EDGE): { width: number; height: number } {
  const longEdge = Math.max(width, height);
  if (longEdge <= maxEdge) return { width, height };
  const scale = maxEdge / longEdge;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("could not decode image"));
    img.src = url;
  });
}

/**
 * Resizes a browser-decodable image to at most 2048px on the longest edge and
 * exports a JPEG at quality 0.90. Returns null if the browser cannot decode the
 * file (e.g. HEIC on Windows Chrome) or the result is not actually smaller.
 */
export async function downscaleImageFile(file: File, maxEdge = CLIENT_MAX_EDGE, quality = CLIENT_JPEG_QUALITY): Promise<Blob | null> {
  if (typeof window === "undefined" || typeof Image === "undefined" || typeof document === "undefined") return null;
  let url: string | undefined;
  try {
    url = URL.createObjectURL(file);
    const img = await loadImage(url);
    const { width, height } = scaleDimensions(img.naturalWidth, img.naturalHeight, maxEdge);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/jpeg", quality));
    if (!blob) return null;
    // Only return the result if it is actually smaller than the source.
    if (blob.size >= file.size) return null;
    return blob;
  } catch {
    return null;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

/** A small HEIC can still be converted on the server when this browser can't display it. */
export async function preparePhoto(candidate: File, maxBytes: number) {
  const heic = /^image\/hei[cf]$/i.test(candidate.type) || /\.hei[cf]$/i.test(candidate.name);
  if (!candidate.size || (!heic && !/^image\/(jpeg|png|webp)$/i.test(candidate.type) &&
      !/\.(jpe?g|png|webp)$/i.test(candidate.name))) return null;

  let file = candidate;
  if (file.size > maxBytes) {
    const resized = await downscaleImageFile(file);
    if (!resized || resized.size > maxBytes) return null;
    file = new File([resized], "portrait.jpg", { type: "image/jpeg" });
  }
  const thumbnail = URL.createObjectURL(file);
  try {
    await loadImage(thumbnail);
    return { file, thumbnail };
  } catch {
    URL.revokeObjectURL(thumbnail);
    return heic && file === candidate ? { file, thumbnail: null } : null;
  }
}
