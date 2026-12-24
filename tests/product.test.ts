import { describe, expect, it } from "vitest";
import { copy } from "@/lib/copy";
import { PRODUCT, parseOrderSelection, quoteOrder } from "@/lib/product";

describe("locked Posterlab pricing", () => {
  it("quotes all four physical totals: $99, $114, $149 and $164", () => {
    expect(quoteOrder({ frame: "black", pack: "single", digitalBump: false }).amountCents).toBe(9900);
    expect(quoteOrder({ frame: "oak", pack: "single", digitalBump: true }).amountCents).toBe(11400);
    const twoPack = quoteOrder({ frame: "black", pack: "two_pack", digitalBump: false });
    expect(twoPack.amountCents).toBe(14900);
    expect(twoPack.frameCount).toBe(2);
    expect(twoPack.arteloUnitPriceDollars).toBe(74.5);
    const twoPackDigital = quoteOrder({ frame: "black", pack: "two_pack", digitalBump: true });
    expect(twoPackDigital.amountCents).toBe(16400);
    expect(twoPackDigital.frameCount).toBe(2);
    expect(PRODUCT.hiddenDigitalOnlyPriceCents).toBe(2900);
  });

  it("never quotes the hidden $29 digital-only option in the main flow", () => {
    const amounts = new Set<number>();
    for (const frame of ["black", "oak"] as const) {
      for (const pack of ["single", "two_pack"] as const) {
        for (const digitalBump of [false, true]) {
          const selection = parseOrderSelection({ frame, pack, digitalBump });
          amounts.add(quoteOrder(selection).amountCents);
        }
      }
    }
    expect([...amounts].sort((a, b) => a - b)).toEqual([9900, 11400, 14900, 16400]);
  });

  it("rejects unknown frames and invalid booleans, but accepts the 2-pack + digital combo", () => {
    expect(() => parseOrderSelection({ frame: "gold" })).toThrow();
    expect(() => parseOrderSelection({ pack: "three_pack" })).toThrow();
    expect(() => parseOrderSelection({ digitalBump: "maybe" })).toThrow();
    expect(parseOrderSelection({ pack: "two_pack", digitalBump: true })).toEqual({
      frame: "black",
      pack: "two_pack",
      digitalBump: true,
      digitalOnly: false,
    });
    expect(quoteOrder({ frame: "black", pack: "single", digitalBump: false, digitalOnly: true }).amountCents).toBe(2900);
  });

  it("main funnel copy never shows $29, fake hand-painted claims or unqualified Made in USA", () => {
    const mainFlow = JSON.stringify({
      hero: copy.hero,
      styles: copy.styles,
      upload: copy.create.upload,
      loading: copy.create.loading,
      preview: copy.create.preview,
      checkout: copy.create.checkout,
    });
    expect(mainFlow).not.toContain("$29");
    expect(mainFlow).not.toMatch(/hand-painted by artists/i);
    expect(mainFlow).not.toMatch(/(?<!not )\bMade in USA\b/i);
    expect(mainFlow).toContain("Printed & framed in the USA");
    expect(JSON.stringify(copy.create.exit_intent)).toContain("$29");
  });
});
