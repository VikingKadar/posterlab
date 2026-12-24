import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { analyticsUrl } from "@/lib/analytics-url";
import { offers, findOffer, previewSelection } from "@/lib/catalog";
import { copy, previewCount } from "@/lib/copy";
import { quoteOrder } from "@/lib/product";
import { buildRecoveryUrl, verifyRecoveryToken } from "@/lib/recovery-link";
import { productJsonLd } from "@/lib/seo";
import { publicStorefront } from "@/lib/storefront";
import { calendarDraft, delimited, merchantDraft, pinterestDraft } from "../scripts/growth";

afterEach(() => vi.unstubAllEnvs());

describe("growth pack", () => {
  it("uses the same four offers on the page, in the sitemap, at checkout and in the held feed", async () => {
    vi.stubEnv("POSTERLAB_STOREFRONT_LIVE", "false");
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    const rows = merchantDraft();
    expect(rows.map((row) => row.price)).toEqual(["99.00 USD", "114.00 USD", "149.00 USD", "164.00 USD"]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(4);
    expect(new Set(rows.map((row) => row.image_link)).size).toBe(4);
    expect(findOffer("unknown")).toBeUndefined();
    for (const [i, offer] of offers.entries()) {
      const row = rows[i];
      expect(paths).toContain(offer.path);
      expect(new URL(row.link).pathname).toBe(offer.path);
      expect(row.availability).toBe("out_of_stock");
      expect(row.structured_title).toMatch(/^trained_algorithmic_media:.+/);
      expect(row.structured_description).toMatch(/^trained_algorithmic_media:.+/);
      expect(row.multipack).toBe(offer.count === 2 ? "2" : "");
      const schema = productJsonLd(undefined, offer);
      expect(schema.offers).toHaveLength(1);
      expect(schema.offers[0]).toMatchObject({ price: String(offer.price / 100), sku: offer.sku, availability: "https://schema.org/OutOfStock" });
      expect(new URL(schema.image).pathname).toEqual(new URL(row.image_link).pathname);
      const choice = previewSelection(findOffer(offer.slug));
      expect(choice.digitalBump).toBe(false);
      expect(quoteOrder({ ...choice, digitalBump: offer.digital }).amountCents).toBe(offer.price);
      const meta = await sharp(readFileSync("public" + offer.image)).metadata();
      expect([meta.width, meta.height]).toEqual([1600, 1600]);
      expect(meta.xmp?.toString()).toContain("trainedAlgorithmicMedia");
    }
  });

  it("keeps all 25 unique tracked Pins on hold across the five boards", () => {
    const rows = pinterestDraft();
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(rows).toHaveLength(25);
    expect(new Set(rows.map((row) => row["Pinterest board"])).size).toBe(5);
    expect(new Set(rows.map((row) => row.Title)).size).toBe(25);
    expect(new Set(rows.map((row) => row["Publish date"])).size).toBe(25);
    expect(delimited(rows, ",").split("\n")[0]).toBe("Title,Media URL,Pinterest board,Thumbnail,Description,Link,Publish date,Keywords");
    for (const [index, row] of rows.entries()) {
      const url = new URL(row.Link);
      expect(url.origin).toBe("https://posterlab.ai");
      expect(paths).toContain(url.pathname);
      expect(url.searchParams.get("utm_content")).toBe("pin_" + String(index + 1).padStart(2, "0"));
      expect(row["Media URL"]).toBe("");
      expect(row.Title + row.Description).not.toMatch(/20 seconds/i);
    }
    const calendar = calendarDraft();
    expect(calendar[0]["Publish time (ET)"]).toContain("11:00 AM");
    expect(calendar[2]["Publish time (ET)"]).toContain("8:00 PM");
    expect(calendar.every((pin) => pin.Status === "HOLD")).toBe(true);
  });

  it("keeps staging visibly separate even when live credentials are present", () => {
    const live = { image: "gemini", payments: "live", printer: "live" } as const;
    vi.stubEnv("POSTERLAB_STOREFRONT_LIVE", "true");
    vi.stubEnv("ALLOW_LIVE_STRIPE", "true");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(publicStorefront(live)).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(publicStorefront(live)).toBe(true);
    expect(publicStorefront({ ...live, printer: "test" })).toBe(false);
  });

  it("prevents stale recovery URLs and omits private preview identifiers in analytics", () => {
    const nowMs = Date.parse("2026-12-23T12:00:00Z");
    const expiresAt = new Date(nowMs + 60_000).toISOString();
    const url = new URL(buildRecoveryUrl("sample", "https://posterlab.ai", { nowMs, expiresAt }));
    expect(verifyRecoveryToken("sample", url.searchParams.get("r")!, nowMs + 61_000)).toBe(false);
    expect(buildRecoveryUrl("sample", url.origin, { nowMs: nowMs + 61_000, expiresAt })).toBe("");
    expect(analyticsUrl(url.href)).toBe(url.origin + "/preview");
    expect(analyticsUrl(url.href, true)).toBe(url.origin);
    expect(analyticsUrl(offers[0].path)).toBe(offers[0].path);
  });

  it("handles quota grammar and describes matching copies on both pet pages", () => {
    expect(previewCount(null)).toBe("");
    expect(previewCount(1)).toBe("1 free preview available");
    expect(previewCount(2)).toBe("2 free previews available");
    for (const page of [copy.pages.custom_dog_portrait, copy.pages.custom_cat_portrait]) {
      expect(JSON.stringify(page)).toContain("same style and frame finish");
      expect(JSON.stringify(page)).not.toMatch(/about 20 seconds|different style for each/i);
    }
  });
});
