import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { landingContent, landingMetadata, landingStyleId, type LandingSlug } from "@/lib/seo";

const landings: readonly [LandingSlug, string, string][] = [
  ["custom-dog-portrait", "/custom-dog-portrait", "gallery"],
  ["custom-cat-portrait", "/custom-cat-portrait", "scandinavian"],
  ["the-gallery", "/styles/the-gallery", "gallery"],
  ["the-royal", "/styles/the-royal", "royal"],
  ["the-scandinavian", "/styles/the-scandinavian", "scandinavian"],
];

describe("search landings", () => {
  it.each(landings)("keeps %s on its own example and canonical URL", (slug, path, style) => {
    const content = landingContent(slug);
    const metadata = landingMetadata(content);
    expect(metadata.title).toEqual({ absolute: content.meta_title });
    expect(metadata.openGraph?.title).toBe(content.meta_title);
    expect(metadata.openGraph?.url).toBe(path);
    expect(metadata.alternates?.canonical).toBe(path);
    expect(content.meta_title.match(/Posterlab/gi)).toHaveLength(1);
    expect(content.meta_description).not.toMatch(/free shipping|printed & framed in the USA/i);
    expect(landingStyleId(slug)).toBe(style);
  });

  it("uses a distinct title for every landing", () => {
    const titles = landings.map(([slug]) => landingContent(slug).meta_title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("lists each landing once and excludes order, preview, checkout and API routes", () => {
    const paths = sitemap().map(entry => new URL(entry.url).pathname);
    for (const [, path] of landings) {
      expect(paths.filter(item => item === path)).toHaveLength(1);
    }
    for (const path of paths) {
      expect(path).not.toMatch(/^\/(order-status|preview|checkout|success|api)(\/|$)/);
    }
  });
});
