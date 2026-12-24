import siteCopy from "../../content/site-copy.json";
import { MAX_UPLOAD_MB } from "@/lib/uploads";

/** Approved US-English copy from content/site-copy.json (v2.4). */
export const copy = siteCopy;

export function fillCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key: string) =>
    values[key] === undefined ? match : String(values[key]),
  );
}

export const copyValues = {
  MAX_UPLOAD_MB,
};

export function previewCount(count: number | null): string {
  if (count === null) return "";
  const upload = copy.create.upload;
  if (!count) return upload.none_left;
  return count === 1 ? upload.one_left : fillCopy(upload.previews_left, { PREVIEWS_LEFT: count });
}
