import { describe, expect, it } from "vitest";
import { canOrderPreview, dimensionLabel, ORDER_WIDTH, PRINT_WIDTHS, WALL_HEIGHT, WALL_WIDTH, wallScale } from "@/components/portrait-scale";
import { PRODUCT } from "@/lib/product";

describe("framed preview at fixed room scale", () => {
  it("uses the only physical product for the checkout size", () => {
    expect(dimensionLabel(ORDER_WIDTH).replaceAll(" ", "").replace("″", '"')).toBe(PRODUCT.sizeLabel);
    expect(PRINT_WIDTHS.map(dimensionLabel)).toEqual(["12 × 16″", "18 × 24″", "24 × 32″"]);
  });

  it.each(PRINT_WIDTHS)("shows a %i inch print, with the same moulding, above the console", (width) => {
    const scale = wallScale(width);
    const outer = WALL_WIDTH * scale.outerWidthPercent / 100;
    const edge = outer * scale.mouldingPercent / 100;
    expect(edge).toBeCloseTo(0.7);
    expect(outer - 2 * edge).toBeCloseTo(width);
    const halfHeight = width * 2 / 3 + edge;
    expect(WALL_HEIGHT * 0.4 - halfHeight).toBeGreaterThan(0);
    expect(WALL_HEIGHT * 0.4 + halfHeight).toBeLessThan(41);
  });

  it("requires a loaded image and an explicit switch back to the available size", () => {
    for (const width of PRINT_WIDTHS) {
      expect(canOrderPreview(width, "loading", false)).toBe(false);
      expect(canOrderPreview(width, "error", false)).toBe(false);
      expect(canOrderPreview(width, "ready", true)).toBe(false);
    }
    expect(PRINT_WIDTHS.filter(width => canOrderPreview(width, "ready", false))).toEqual([12]);
  });
});
