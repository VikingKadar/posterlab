import { readFile } from "node:fs/promises";
import path from "node:path";
import faqSchema from "../../content/faq-schema.json";
import { cutoffSnapshot } from "@/lib/cutoff";
import { fillPublicPlaceholders } from "@/lib/site-config";

/** FAQ entries from content/faq-schema.json (the single source of truth). */
export function faqEntries(): { q: string; a: string }[] {
  const main = (faqSchema as { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] }).mainEntity ?? [];
  const delivery = cutoffSnapshot().faqDelivery;
  return main.map((entry) => {
    const q = entry.name ?? "";
    const a = q === "How long does delivery take?" ? delivery : fillPublicPlaceholders(entry.acceptedAnswer?.text ?? "");
    return { q, a };
  });
}

/** Reads a markdown page from content/pages/*.md. */
export async function readPageMarkdown(fileName: string): Promise<string> {
  const full = path.join(process.cwd(), "content", "pages", fileName);
  const source = await readFile(full, "utf8");
  return fillPublicPlaceholders(source);
}
