import { describe, expect, it } from "vitest";
import { copy } from "@/lib/copy";
import { PRODUCT, parseOrderSelection, quoteOrder } from "@/lib/product";

describe("locked Posterlab pricing", () => {
  it("quotes only $99, $114 and $149 from the server-side selection", () => {
    expect(quoteOrder({ frame: "black", pack: "single", digitalBump: false }).amountCents).toBe(9900);
    expect(quoteOrder({ frame: "oak", pack: "single", digitalBump: true }).amountCents).toBe(11400);
    const twoPack = quoteOrder({ frame: "black", pack: "two_pack", digitalBump: false });
    expect(twoPack.amountCents).toBe(14900);
    expect(twoPack.frameCount).toBe(2);
    expect(twoPack.arteloUnitPriceDollars).toBe(74.5);
    expect(PRODUCT.hiddenDigitalOnlyPriceCents).toBe(2900);
  });

  it("never quotes the hidden $29 digital-only option in the main flow", () => {
    const amounts = new Set<number>();
    for (const frame of ["black", "oak"] as const) {
      for (const pack of ["single", "two_pack"] as const) {
        for (const digitalBump of [false, true]) {
          if (pack === "two_pack" && digitalBump) continue;
          const selection = parseOrderSelection({ frame, pack, digitalBump });
          amounts.add(quoteOrder(selection).amountCents);
        }
      }
    }
    expect([...amounts].sort((a, b) => a - b)).toEqual([9900, 11400, 14900]);
  });

  it("rejects unknown frames, invalid booleans and combining the 2-pack with the single digital bump", () => {
    expect(() => parseOrderSelection({ frame: "gold" })).toThrow();
    expect(() => parseOrderSelection({ pack: "three_pack" })).toThrow();
    expect(() => parseOrderSelection({ digitalBump: "maybe" })).toThrow();
    expect(() => parseOrderSelection({ pack: "two_pack", digitalBump: true })).toThrow(/cannot be combined/);
  });

  it("main funnel copy never shows $29, fake hand-painted claims or unqualified Made in USA", () => {
    const mainFlow = JSON.stringify({
      hero: copy.hero,
      styles: copy.styles,
      frame_selector: copy.frame_selector,
      upload: copy.upload,
      loading: copy.loading,
      preview_result: copy.preview_result,
      checkout: copy.checkout,
    });
    expect(mainFlow).not.toContain("$29");
    expect(mainFlow).not.toMatch(/hand-painted by artists/i);
    expect(mainFlow).not.toMatch(/(?<!not )\bMade in USA\b/i);
    expect(mainFlow).toContain("Printed & framed in the USA");
    expect(JSON.stringify(copy.exit_intent)).toContain("$29");
  });
});
