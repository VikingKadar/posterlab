import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { productJsonLd } from "@/lib/seo";
import { frontmatterField, markdownToHtml } from "@/lib/markdown";

const ROOT = process.cwd();
it.each(["\n","\r\n"])("renders the privacy title once regardless of line endings %#", newline => {
  const policy = readFileSync(path.join(ROOT, "content/pages/privacy.md"), "utf8").replace(/\r?\n/g, newline);
  const title = frontmatterField(policy, "title");
  expect(title).toBe("Privacy Policy");
  const body = markdownToHtml(policy, { skipTitle: title });
  expect(body).not.toContain("<h1");
  expect(body).toContain("Your Privacy Choices");
});
const FORBIDDEN = /archival|solid wood|no glare|museum-grade/i;
const TEXT_EXTENSION = /\.(ts|tsx|js|jsx|md|txt|html|json|css)$/;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

describe("seo content", () => {
  it("registers the two new routes in the sitemap", async () => {
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain("/valentines-pet-portrait");
    expect(urls).toContain("/custom-pet-portrait-guide");
  });

  it("productJsonLd lists all 4 locked offers with zero ratings", () => {
    const data = productJsonLd();
    expect(data.offers.map((offer) => offer.price)).toEqual(["99", "114", "149", "164"]);
    expect(data).not.toHaveProperty("countryOfOrigin");
    for (const offer of data.offers) expect(offer).not.toHaveProperty("shippingDetails");
    expect(data.size).toBe("12×16 inches");
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|review/i);
  });

  it("ships public/llms.txt with the offer, styles and key URLs", () => {
    const text = readFileSync(path.join(ROOT, "public", "llms.txt"), "utf8");
    expect(text).toContain("$99");
    expect(text).toContain("$164");
    expect(text).toContain("The Royal");
    expect(text).toContain("/valentines-pet-portrait");
    expect(text).toContain("/custom-pet-portrait-guide");
    expect(text).not.toMatch(FORBIDDEN);
  });

  it("contains zero forbidden words in src, public, docs/copy and content/pages", () => {
    const dirs = ["src", "public", "docs/copy", "content/pages"].filter((dir) => existsSync(path.join(ROOT, dir)));
    const offenders: string[] = [];
    for (const dir of dirs) {
      for (const file of walk(path.join(ROOT, dir))) {
        if (!TEXT_EXTENSION.test(file)) continue;
        if (FORBIDDEN.test(readFileSync(file, "utf8"))) offenders.push(path.relative(ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
