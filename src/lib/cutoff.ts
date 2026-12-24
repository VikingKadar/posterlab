/**
 * Valentine 2027 delivery windows.
 *
 * Order-by date is January 27, 2027 (US Eastern, end of day). That date is a
 * conservative planning cutoff from typical production plus transit, not a
 * carrier guarantee. After January 27 the shop keeps selling framed portraits
 * through February 3 with the printable Gift Reveal as the on-day gift.
 * $29 digital-only is public from February 4; before that it is exit-intent only.
 */

export const VALENTINE_YEAR = 2027;
export const ORDER_BY_ISO = "2027-01-27";
export const FRAMED_SELLING_ENDS_ISO = "2027-02-03";
export const DIGITAL_ONLY_PUBLIC_ISO = "2027-02-04";
export const VALENTINE_ISO = "2027-02-14";

export const PRODUCTION_WINDOW = "2–3 business days";
export const TRANSIT_WINDOW = "2–5 business days";
export const DELIVERY_WINDOW = "about 5–10 business days after you order";

export type CutoffPhase = "before_order_by" | "gift_reveal_window" | "after_framed_cutoff" | "after_valentine";

export type CutoffSnapshot = {
  phase: CutoffPhase;
  todayIso: string;
  orderByLabel: string;
  valentineLabel: string;
  banner: string;
  deliveryNote: string;
  productionNote: string;
  faqDelivery: string;
  showDigitalOnlyPublicly: boolean;
};

const EASTERN = "America/New_York";

export function easternIsoDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: EASTERN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatLongDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 2027, (month ?? 1) - 1, day ?? 1)));
}

export function cutoffPhase(now = new Date()): CutoffPhase {
  const today = easternIsoDate(now);
  if (today <= ORDER_BY_ISO) return "before_order_by";
  if (today <= FRAMED_SELLING_ENDS_ISO) return "gift_reveal_window";
  if (today < VALENTINE_ISO) return "after_framed_cutoff";
  return "after_valentine";
}

export function digitalOnlyPublic(now = new Date()): boolean {
  return easternIsoDate(now) >= DIGITAL_ONLY_PUBLIC_ISO;
}

export function expectedDeliveryWindow(now = new Date()): { startLabel: string; endLabel: string; text: string } {
  const start = addBusinessDays(now, 5);
  const end = addBusinessDays(now, 10);
  const startLabel = formatLongDate(easternIsoDate(start));
  const endLabel = formatLongDate(easternIsoDate(end));
  return {
    startLabel,
    endLabel,
    text: `${startLabel}–${endLabel}`,
  };
}

export function cutoffSnapshot(now = new Date()): CutoffSnapshot {
  const phase = cutoffPhase(now);
  const orderByLabel = formatLongDate(ORDER_BY_ISO);
  const valentineLabel = formatLongDate(VALENTINE_ISO);
  const productionNote = `Printed and framed in ${PRODUCTION_WINDOW}, then shipped in the USA in ${TRANSIT_WINDOW}. Typical arrival is ${DELIVERY_WINDOW}.`;
  const showDigitalOnlyPublicly = digitalOnlyPublic(now);

  if (phase === "before_order_by") {
    return {
      phase,
      todayIso: easternIsoDate(now),
      orderByLabel,
      valentineLabel,
      banner: `Order by ${orderByLabel} if you want the framed portrait before Valentine's Day. Typical arrival is ${DELIVERY_WINDOW}.`,
      deliveryNote: `If you order by ${orderByLabel}, the framed portrait is planned to arrive before ${valentineLabel}. Delivery dates are estimates based on typical production and shipping, not a guaranteed arrival day. Every order includes a printable Gift Reveal PDF.`,
      productionNote,
      faqDelivery: `Portraits are printed and framed to order in the USA in ${PRODUCTION_WINDOW}, then shipped with free US tracking in ${TRANSIT_WINDOW}. Typical arrival is ${DELIVERY_WINDOW}. Order by ${orderByLabel} if you want the framed portrait before Valentine's Day. That date is a planning cutoff, not a guaranteed delivery promise. A printable Gift Reveal PDF is included with every order.`,
      showDigitalOnlyPublicly,
    };
  }

  if (phase === "gift_reveal_window") {
    return {
      phase,
      todayIso: easternIsoDate(now),
      orderByLabel,
      valentineLabel,
      banner: `Framed portraits ordered now are planned to arrive after Valentine's Day. Your printable Gift Reveal PDF is ready after payment.`,
      deliveryNote: `The ${orderByLabel} planning cutoff has passed. Framed portraits ordered now are expected to arrive after ${valentineLabel}. Typical arrival is ${DELIVERY_WINDOW}. Every order still includes a printable Gift Reveal PDF you can give on the day.`,
      productionNote,
      faqDelivery: `The ${orderByLabel} planning cutoff for Valentine's arrival has passed. Framed portraits ordered now are expected after ${valentineLabel}. Typical arrival is ${DELIVERY_WINDOW}. Every order includes a printable Gift Reveal PDF you can give on Valentine's Day.`,
      showDigitalOnlyPublicly,
    };
  }

  return {
    phase,
    todayIso: easternIsoDate(now),
    orderByLabel,
    valentineLabel,
    banner: showDigitalOnlyPublicly
      ? `Need a gift now? The digital portrait and printable Gift Reveal are $29. Framed portraits still ship with free US shipping.`
      : `Framed portraits ordered now arrive after Valentine's Day. Typical arrival is ${DELIVERY_WINDOW}.`,
    deliveryNote: `Framed portraits ordered now are expected after ${valentineLabel}. Typical arrival is ${DELIVERY_WINDOW}. A printable Gift Reveal PDF is included.`,
    productionNote,
    faqDelivery: `Framed portraits are printed and framed in ${PRODUCTION_WINDOW} and typically arrive ${DELIVERY_WINDOW}. A printable Gift Reveal PDF is included with every order.`,
    showDigitalOnlyPublicly,
  };
}

function addBusinessDays(from: Date, days: number): Date {
  const cursor = new Date(from.getTime());
  let left = days;
  while (left > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: EASTERN }).format(cursor);
    if (weekday !== "Sat" && weekday !== "Sun") left -= 1;
  }
  return cursor;
}
