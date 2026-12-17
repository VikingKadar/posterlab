import { describe, expect, it } from "vitest";
import { STYLES, getStyle, publicStyles } from "@/lib/styles";

describe("styles", () => {
  it("keeps the four launch styles and their draft prompts", () => {
    expect(STYLES.map((style) => style.id)).toEqual([
      "royal-valentine",
      "watercolor-sweetheart",
      "dad-my-king",
      "dog-dad-valentine",
    ]);
    for (const style of STYLES) {
      expect(style.prompt).toContain("portrait orientation 3:4");
      expect(style.prompt).toContain("No text.");
      expect(getStyle(style.id)?.name).toBe(style.name);
    }
    expect(getStyle("dog-dad-valentine")?.acceptsSecondPhoto).toBe(true);
    expect(publicStyles().every((style) => !("prompt" in style))).toBe(true);
  });
});
