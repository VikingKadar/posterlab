import { AppError } from "@/lib/errors";

/**
 * Locked Posterlab product facts (AGENTS.md, 21 Dec 2026).
 * Single product family, USD only, US shipping only.
 */
export const FRAME_IDS = ["black", "oak"] as const;
export type FrameId = (typeof FRAME_IDS)[number];

export const PACK_IDS = ["single", "two_pack"] as const;
export type PackId = (typeof PACK_IDS)[number];

export type OrderSelection = {
  frame: FrameId;
  pack: PackId;
  digitalBump: boolean;
  /** Hidden $29 file-only order. Never offered in the main package picker. */
  digitalOnly?: boolean;
};

export const DEFAULT_ORDER_SELECTION: OrderSelection = {
  frame: "black",
  pack: "single",
  digitalBump: false,
  digitalOnly: false,
};

export const FRAME_OPTIONS: readonly {
  id: FrameId;
  name: string;
  description: string;
  arteloFrameColor: "BlackOak" | "NaturalOak";
}[] = [
  {
    id: "black",
    name: "Black",
    description: "A clean, defined edge.",
    arteloFrameColor: "BlackOak",
  },
  {
    id: "oak",
    name: "Natural Oak",
    description: "A lighter, warmer finish.",
    arteloFrameColor: "NaturalOak",
  },
];

export const PRODUCT = {
  name: "Framed 12×16 Portrait",
  sizeLabel: '12×16"',
  sizeApi: "x12x16",
  currency: "USD" as const,
  basePriceCents: 9900,
  digitalBumpCents: 1500,
  digitalPriceCents: 11400,
  twoPackPriceCents: 14900,
  /** Never shown in the main flow. Reserved for exit-intent / recovery / after 3 Feb. */
  hiddenDigitalOnlyPriceCents: 2900,
  freeShippingLabel: "Free US Shipping",
  printedClaim: "Printed & framed in the USA",
  previewsPerVisitor: 2,
  previewMaxEdge: 800,
  printWidth: 3675,
  printHeight: 4875,
  printDpi: 300,
  maxUploadBytes: 4 * 1024 * 1024,
  artelo: {
    catalogProductId: "IndividualArtPrint" as const,
    orientation: "Vertical" as const,
    paperType: "MattePoster" as const,
    includeFramingService: true,
    includeHangingPins: false,
    includeMats: false,
  },
} as const;

export type OrderLine = {
  id: "framed" | "digital" | "two_pack";
  name: string;
  unitAmountCents: number;
  quantity: number;
};

export type OrderQuote = {
  selection: OrderSelection;
  amountCents: number;
  valueDollars: number;
  currency: "USD";
  frameCount: number;
  arteloUnitPriceDollars: number;
  lines: OrderLine[];
  itemNames: string[];
  itemCount: number;
};

export function getFrame(id: FrameId) {
  const frame = FRAME_OPTIONS.find((item) => item.id === id);
  if (!frame) throw new AppError("Choose Black or Natural Oak.", 400);
  return frame;
}

/** Validate an order selection from an API request or Stripe metadata. */
export function parseOrderSelection(input: unknown): OrderSelection {
  const record = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const rawFrame = record.frame;
  const rawPack = record.pack;
  const rawDigital = record.digitalBump ?? record.digital_bump;
  const rawDigitalOnly = record.digitalOnly ?? record.digital_only;

  const frame = rawFrame === undefined || rawFrame === "" ? "black" : rawFrame;
  if (frame !== "black" && frame !== "oak") {
    throw new AppError("Choose Black or Natural Oak.", 400);
  }

  const pack = rawPack === undefined || rawPack === "" ? "single" : rawPack;
  if (pack !== "single" && pack !== "two_pack") {
    throw new AppError("Choose a single portrait or the 2-pack.", 400);
  }

  let digitalBump = false;
  if (typeof rawDigital === "boolean") digitalBump = rawDigital;
  else if (rawDigital === "true" || rawDigital === "1") digitalBump = true;
  else if (rawDigital === "false" || rawDigital === "0" || rawDigital === undefined || rawDigital === "") {
    digitalBump = false;
  } else {
    throw new AppError("The digital file option must be true or false.", 400);
  }

  let digitalOnly = false;
  if (typeof rawDigitalOnly === "boolean") digitalOnly = rawDigitalOnly;
  else if (rawDigitalOnly === "true" || rawDigitalOnly === "1") digitalOnly = true;
  else if (
    rawDigitalOnly === "false" ||
    rawDigitalOnly === "0" ||
    rawDigitalOnly === undefined ||
    rawDigitalOnly === ""
  ) {
    digitalOnly = false;
  } else {
    throw new AppError("The digital-only option must be true or false.", 400);
  }

  if (digitalOnly) {
    return { frame: "black", pack: "single", digitalBump: false, digitalOnly: true };
  }

  return { frame, pack, digitalBump, digitalOnly: false };
}

export function serializeSelection(selection: OrderSelection) {
  return {
    frame: selection.frame,
    pack: selection.pack,
    digital_bump: selection.digitalBump,
    digitalBump: selection.digitalBump,
    digital_only: Boolean(selection.digitalOnly),
    digitalOnly: Boolean(selection.digitalOnly),
  };
}

export function selectionEquals(a: OrderSelection, b: OrderSelection): boolean {
  return (
    a.frame === b.frame &&
    a.pack === b.pack &&
    a.digitalBump === b.digitalBump &&
    Boolean(a.digitalOnly) === Boolean(b.digitalOnly)
  );
}

/**
 * Server-side source of truth for $99 / $114 / $149 / $164.
 * The digital file (+$15) is an optional line item on top of either pack.
 */
export function quoteOrder(input: OrderSelection, styleName?: string): OrderQuote {
  const selection = parseOrderSelection(input);
  const styleSuffix = styleName ? ` — ${styleName}` : "";

  if (selection.digitalOnly) {
    const lines: OrderLine[] = [
      {
        id: "digital",
        name: `High-Resolution Digital Portrait${styleSuffix}`,
        unitAmountCents: PRODUCT.hiddenDigitalOnlyPriceCents,
        quantity: 1,
      },
    ];
    return {
      selection,
      amountCents: PRODUCT.hiddenDigitalOnlyPriceCents,
      valueDollars: PRODUCT.hiddenDigitalOnlyPriceCents / 100,
      currency: "USD",
      frameCount: 0,
      arteloUnitPriceDollars: 0,
      lines,
      itemNames: lines.map((line) => line.name),
      itemCount: 1,
    };
  }

  if (selection.pack === "two_pack") {
    const lines: OrderLine[] = [
      {
        id: "two_pack",
        name: `2-Pack · Two 12×16" Framed Portraits${styleSuffix}`,
        unitAmountCents: PRODUCT.twoPackPriceCents,
        quantity: 1,
      },
    ];
    if (selection.digitalBump) {
      lines.push({
        id: "digital",
        name: "High-Resolution Digital File",
        unitAmountCents: PRODUCT.digitalBumpCents,
        quantity: 1,
      });
    }
    const amountCents = selection.digitalBump
      ? PRODUCT.twoPackPriceCents + PRODUCT.digitalBumpCents
      : PRODUCT.twoPackPriceCents;
    return {
      selection,
      amountCents,
      valueDollars: amountCents / 100,
      currency: "USD",
      frameCount: 2,
      arteloUnitPriceDollars: PRODUCT.twoPackPriceCents / 100 / 2,
      lines,
      itemNames: lines.map((line) => line.name),
      itemCount: 2,
    };
  }

  const lines: OrderLine[] = [
    {
      id: "framed",
      name: `12×16" Framed Portrait${styleSuffix}`,
      unitAmountCents: PRODUCT.basePriceCents,
      quantity: 1,
    },
  ];
  if (selection.digitalBump) {
    lines.push({
      id: "digital",
      name: "High-Resolution Digital File",
      unitAmountCents: PRODUCT.digitalBumpCents,
      quantity: 1,
    });
  }
  const amountCents = selection.digitalBump ? PRODUCT.digitalPriceCents : PRODUCT.basePriceCents;
  return {
    selection,
    amountCents,
    valueDollars: amountCents / 100,
    currency: "USD",
    frameCount: 1,
    arteloUnitPriceDollars: PRODUCT.basePriceCents / 100,
    lines,
    itemNames: lines.map((line) => line.name),
    itemCount: 1,
  };
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
