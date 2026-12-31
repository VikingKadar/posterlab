// All measurements are inches. Keep comparison dimensions out of OrderSelection.
export const PRINT_WIDTHS = [12, 18, 24] as const;
export type PrintWidth = (typeof PRINT_WIDTHS)[number];
export const ORDER_WIDTH = PRINT_WIDTHS[0];
export const WALL_WIDTH = 76;
export const WALL_HEIGHT = 52;
const PROFILE = 0.7;

export function dimensionLabel(width: PrintWidth) {
  return `${width} × ${width * 4 / 3}″`;
}

// Keep the moulding thickness constant in the scene. The artwork, not the
// outer frame, must double in both directions from 12×16 to 24×32.
export function wallScale(width: PrintWidth) {
  const outer = width + 2 * PROFILE;
  return {
    outerWidthPercent: 100 * outer / WALL_WIDTH,
    mouldingPercent: 100 * PROFILE / outer,
  };
}

export function canOrderPreview(width: PrintWidth, imageState: "loading" | "ready" | "error", locked: boolean) {
  return width === ORDER_WIDTH && imageState === "ready" && !locked;
}
