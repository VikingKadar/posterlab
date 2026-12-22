import { readFile } from "node:fs/promises";
import path from "node:path";
import faqSchema from "../../content/faq-schema.json";

/** FAQ entries from content/faq-schema.json (the single source of truth). */
export function faqEntries(): { q: string; a: string }[] {
  const main = (faqSchema as { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] }).mainEntity ?? [];
  return main.map((entry) => ({
    q: entry.name ?? "",
    a: entry.acceptedAnswer?.text ?? "",
  }));
}

/** Reads a markdown page from content/pages/*.md. */
export async function readPageMarkdown(fileName: string): Promise<string> {
  const full = path.join(process.cwd(), "content", "pages", fileName);
  return readFile(full, "utf8");
}
