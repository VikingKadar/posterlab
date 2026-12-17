/**
 * The only product Posterlab sells in this test.
 * $89 framed 12×16, US shipping included in the price (margin sheet, Artelo oak frame).
 *
 * Artelo catalog assumptions, to confirm before any live order:
 * - "inramad poster ekram" maps to IndividualArtPrint, size x12x16, frameColor NaturalOak,
 *   paperType MattePoster, includeFramingService true.
 * - frameStyle is omitted. The public place-an-order example keys the frame off frameColor.
 * - Hanging pins are off so the payload stays close to the benchmarked framed poster.
 */
export const PRODUCT = {
  name: "Framed 12×16 portrait",
  sizeLabel: "12×16 in",
  priceUsd: 89,
  priceCents: 8900,
  currency: "USD" as const,
  shippingLabel: "US shipping included",
  frameLabel: "Oak frame, print fitted in the frame",
  artelo: {
    catalogProductId: "IndividualArtPrint" as const,
    size: "x12x16" as const,
    orientation: "Vertical" as const,
    frameColor: "NaturalOak" as const,
    paperType: "MattePoster" as const,
    includeFramingService: true,
    includeHangingPins: false,
    includeMats: false,
  },
};

/** 12×16 inches at 300 dpi. 4K model output is a bit smaller and is fitted up to this. */
export const PRINT_WIDTH = 3600;
export const PRINT_HEIGHT = 4800;
export const PREVIEW_MAX_EDGE = 1000;
