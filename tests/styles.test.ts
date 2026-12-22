import { describe, expect, it } from "vitest";
import { STYLES, getStyle, publicStyles } from "@/lib/styles";

describe("locked Valentine's styles", () => {
  it("has exactly gallery, scandinavian and royal — no Dad My King", () => {
    expect(STYLES.map((style) => style.id)).toEqual(["gallery", "scandinavian", "royal"]);
    expect(STYLES.map((style) => style.name)).toEqual(["The Gallery", "The Scandinavian", "The Royal"]);
    expect(STYLES.some((style) => /dad/i.test(style.name))).toBe(false);
  });

  it("keeps prompts server-side and preserves pet identity", () => {
    for (const style of STYLES) {
      expect(style.prompt).toMatch(/Portrait orientation 3:4/i);
      expect(style.prompt).toMatch(/No text/i);
      expect(style.prompt).toMatch(/Preserve the pet's exact identity/i);
      expect(getStyle(style.id)?.name).toBe(style.name);
    }
    expect(publicStyles().every((style) => !("prompt" in style))).toBe(true);
    expect(getStyle("royal-valentine")).toBeUndefined();
    expect(getStyle("dad-my-king")).toBeUndefined();
  });
});
