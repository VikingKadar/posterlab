import { describe, expect, it } from "vitest";
import { scenes } from "@/lib/studio-catalog";
import { destination, fileIssue, usd, collections } from "@/lib/studio-flow";
import { studioEnabled } from "@/lib/studio-mode";
import { DEFAULT_ORDER_SELECTION, PRODUCT, quoteOrder } from "@/lib/product";

describe("Illustrated test studio", () => {
  it.each(scenes)("keeps $id inside its own collection and gates test checkout", scene => {
    const group = scene.group;
    const prefix = "#" + scene.id + "/";
    expect(destination(prefix + "photo", group, false, false).scene).toEqual(scene);
    expect(destination(prefix + "preview", group, true, false).step).toBe("preview");
    expect(destination(prefix + "checkout", group, false, false).step).toBe("photo");
    expect(destination(prefix + "checkout", group, true, false).step).toBe("checkout");
    expect(destination(prefix + "thanks", group, true, false).step).toBe("preview");
    expect(destination(prefix + "thanks", group, true, true).step).toBe("thanks");
    expect(destination(prefix + "photo", group === "men" ? "pets" : "men", true, true).step).toBe("gallery");
  });
  it("uses each collection's own headline artwork", () => {
    for (const c of collections) expect(scenes.find(s => s.id === c.hero)?.group).toBe(c.group);
  });
  it("rejects malformed or unknown scenes and steps", () => {
    for (const hash of ["#M8/photo", "#M1/link", "#M1/preview?query=1", "#M1/checkout/extra"]) {
      expect(destination(hash, "men", true, true).step).toBe("gallery");
    }
  });
  it("accepts only non-empty images within the same size cap as the store", () => {
    for (const type of ["image/webp", "image/png", "image/jpeg"]) {
      expect(fileIssue({ type, size: PRODUCT.maxUploadBytes })).toBe("");
      expect(fileIssue({ type, size: PRODUCT.maxUploadBytes + 1 })).not.toBe("");
      expect(fileIssue({ type, size: 0 })).not.toBe("");
    }
    expect(fileIssue({ type: "image/svg+xml", size: 100 })).not.toBe("");
  });
  it("requires explicit opt-in and blocks live payment, print or indexing", () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: "production" };
    expect(studioEnabled(env)).toBe(false);
    env.POSTERLAB_STUDIO = "1";
    expect(studioEnabled(env)).toBe(true);
    expect(studioEnabled({ ...env, STRIPE_SECRET_KEY: "sk_live" })).toBe(false);
    expect(studioEnabled({ ...env, ARTELO_ALLOW_LIVE_ORDERS: "true" })).toBe(false);
    expect(studioEnabled({ ...env, NEXT_PUBLIC_ALLOW_INDEXING: "true" })).toBe(false);
  });
  it.each([
    ["single", false, false, "$99"], ["single", true, false, "$114"],
    ["two_pack", false, false, "$149"], ["two_pack", true, false, "$164"],
    ["two_pack", true, true, "$29"],
  ] as const)("keeps checkout totals consistent for %s / file=%s / file-only=%s", (pack, digitalBump, digitalOnly, expected) => {
    for (const frame of ["black", "oak"] as const) {
      const quote = quoteOrder({ ...DEFAULT_ORDER_SELECTION, frame, pack, digitalBump, digitalOnly });
      expect(usd(quote.amountCents)).toBe(expected);
      expect(quote.lines.reduce((sum, line) => sum + line.quantity * line.unitAmountCents, 0)).toBe(quote.amountCents);
      if (digitalOnly) expect(quote.frameCount).toBe(0);
    }
  });
});
