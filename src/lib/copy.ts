import siteCopy from "@/content/site-copy.en-US.json";
import { MAX_UPLOAD_MB } from "@/lib/uploads";

/** Approved US-English copy from Claude (docs/copy/posterlab-site-copy.en-US.json). */
export const copy = siteCopy;

export function fillCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key: string) =>
    values[key] === undefined ? match : String(values[key]),
  );
}

export const copyValues = {
  MAX_UPLOAD_MB,
};
