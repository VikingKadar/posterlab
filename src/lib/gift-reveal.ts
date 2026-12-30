import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import type { FrameId } from "@/lib/product";

/**
 * Approved US-English copy from Claude:
 * docs/copy/posterlab-gift-reveal-and-emails.en-US.md → section A.
 * Fields that depend on real fulfillment data (delivery dates, names) stay blank/omitted.
 */
export const GIFT_REVEAL_COPY = {
  frontHeadline: "Something's on its way.",
  frontBody: "It's framed, it's 12 by 16 inches, and you already know the face.",
  hint: "Hint: they're probably sitting next to you right now.",
  greeting: "Happy Valentine's Day, ___________.",
  beingMade: "Your gift is being printed and framed right now:",
  beingMadeSecond: "a portrait of the one who really runs this house,",
  withFrame: "in {{STYLE_NAME}}, ready for the wall.",
  withLove: "With love,",
  back: "Posterlab · Printed & framed in the USA",
} as const;

const DIGITAL_GIFT_COPY = {
  ...GIFT_REVEAL_COPY,
  frontHeadline: "A little surprise for you.",
  frontBody: "You already know this face. Now see it as a work of art.",
  beingMade: "Your gift is a digital portrait",
  beingMadeSecond: "of the one who really runs this house,",
  withFrame: "in {{STYLE_NAME}}.",
  back: "Posterlab · Digital portrait",
};

const COLORS = {
  paper: rgb(0.98, 0.976, 0.965),
  ink: rgb(0.11, 0.11, 0.11),
  muted: rgb(0.36, 0.34, 0.32),
  burgundy: rgb(0.42, 0.114, 0.165),
  gold: rgb(0.69, 0.55, 0.34),
  stone: rgb(0.91, 0.89, 0.86),
  white: rgb(1, 1, 1),
};

export type GiftRevealInput = {
  styleName: string;
  frame: FrameId;
  digitalOnly?: boolean;
  /** Original approved preview (unwatermarked). Omitted for the Surprise variant. */
  previewBytes?: Buffer | null;
  variant?: "sneak" | "surprise";
  deliveryWindowDates?: string;
  orderNumber?: string;
};

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function drawParagraph(
  page: PDFPage,
  text: string,
  options: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    color: ReturnType<typeof rgb>;
    maxWidth: number;
    lineHeight?: number;
    align?: "left" | "center";
  },
): number {
  const lineHeight = options.lineHeight ?? options.size * 1.35;
  let y = options.y;
  for (const line of wrap(text, options.font, options.size, options.maxWidth)) {
    const width = options.font.widthOfTextAtSize(line, options.size);
    const x = options.align === "center" ? options.x + (options.maxWidth - width) / 2 : options.x;
    if (line) page.drawText(line, { x, y, size: options.size, font: options.font, color: options.color });
    y -= lineHeight;
  }
  return y;
}

function frameColors(frame: FrameId) {
  return frame === "oak"
    ? { outer: rgb(0.72, 0.6, 0.45), inner: rgb(0.86, 0.77, 0.64) }
    : { outer: rgb(0.09, 0.09, 0.09), inner: rgb(0.2, 0.2, 0.2) };
}

export async function buildGiftRevealPdf(input: GiftRevealInput): Promise<Uint8Array> {
  const variant = input.variant ?? (input.previewBytes ? "sneak" : "surprise");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Posterlab — Gift Reveal");
  pdf.setAuthor("Posterlab");
  const copy = input.digitalOnly ? DIGITAL_GIFT_COPY : GIFT_REVEAL_COPY;
  pdf.setSubject(input.digitalOnly ? "Your digital portrait" : "Your custom framed portrait is being printed and framed in the USA");
  pdf.setCreator("Posterlab");
  pdf.setLanguage("en-US");

  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const W = 612;
  const H = 792;
  const margin = 62;

  // Page 1 — the outside of the folded card.
  const cover = pdf.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: 0, width: W, height: H, color: COLORS.paper });
  cover.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: COLORS.stone, borderWidth: 1 });
  cover.drawText("P O S T E R L A B", { x: margin, y: H - 88, size: 12, font: sansBold, color: COLORS.ink });
  cover.drawText("A  G I F T  R E V E A L", { x: margin, y: H - 112, size: 8.5, font: sansBold, color: COLORS.burgundy });
  cover.drawLine({ start: { x: margin, y: H - 132 }, end: { x: margin + 44, y: H - 132 }, thickness: 2, color: COLORS.gold });

  drawParagraph(cover, copy.frontHeadline, {
    x: margin,
    y: 500,
    size: 52,
    font: serif,
    color: COLORS.ink,
    maxWidth: W - margin * 2,
    lineHeight: 55,
  });
  drawParagraph(cover, copy.frontBody, {
    x: margin,
    y: 350,
    size: 18,
    font: sans,
    color: COLORS.muted,
    maxWidth: 390,
    lineHeight: 27,
  });
  cover.drawLine({ start: { x: margin, y: 122 }, end: { x: W - margin, y: 122 }, thickness: 0.6, color: COLORS.stone });
  cover.drawText(copy.back, { x: margin, y: 96, size: 10.5, font: sans, color: COLORS.muted });

  // Page 2 — the inside spread.
  const inside = pdf.addPage([W, H]);
  inside.drawRectangle({ x: 0, y: 0, width: W, height: H, color: COLORS.paper });
  inside.drawLine({ start: { x: W / 2, y: 70 }, end: { x: W / 2, y: H - 70 }, thickness: 0.5, color: COLORS.stone });

  const leftX = 50;
  const leftWidth = 248;
  const rightX = 336;
  const rightWidth = 228;

  const imageTop = 628;
  if (variant === "sneak" && input.previewBytes) {
    const jpeg = await sharp(input.previewBytes, { failOn: "none" })
      .rotate()
      .resize(600, 800, { fit: "cover", position: "centre" })
      .jpeg({ quality: 86 })
      .toBuffer();
    const embedded = await pdf.embedJpg(new Uint8Array(jpeg));
    const maxW = 222;
    const maxH = 296;
    const ratio = Math.min(maxW / embedded.width, maxH / embedded.height);
    const imgW = embedded.width * ratio;
    const imgH = embedded.height * ratio;
    const imgX = leftX + (leftWidth - imgW) / 2;
    const imgY = imageTop - imgH;
    const pad = input.digitalOnly ? 0 : 10;
    if (!input.digitalOnly) {
      const { outer, inner } = frameColors(input.frame);
      inside.drawRectangle({ x: imgX - pad - 4, y: imgY - pad - 7, width: imgW + pad * 2 + 8, height: imgH + pad * 2 + 8, color: rgb(0.82, 0.8, 0.77), opacity: 0.35 });
      inside.drawRectangle({ x: imgX - pad, y: imgY - pad, width: imgW + pad * 2, height: imgH + pad * 2, color: outer });
      inside.drawRectangle({ x: imgX - 3, y: imgY - 3, width: imgW + 6, height: imgH + 6, color: inner });
    }
    inside.drawImage(embedded, { x: imgX, y: imgY, width: imgW, height: imgH });
    drawParagraph(inside, copy.hint, {
      x: leftX,
      y: imgY - pad - 28,
      size: 11.5,
      font: serifItalic,
      color: COLORS.muted,
      maxWidth: leftWidth,
      lineHeight: 16,
      align: "center",
    });
  } else {
    drawParagraph(inside, copy.hint, {
      x: leftX,
      y: 430,
      size: 15,
      font: serifItalic,
      color: COLORS.muted,
      maxWidth: leftWidth,
      lineHeight: 22,
      align: "center",
    });
  }

  let y = H - 96;
  y = drawParagraph(inside, copy.greeting, {
    x: rightX,
    y,
    size: 22,
    font: serif,
    color: COLORS.ink,
    maxWidth: rightWidth,
    lineHeight: 27,
  });
  y -= 18;
  y = drawParagraph(inside, copy.beingMade, {
    x: rightX,
    y,
    size: 11.5,
    font: sans,
    color: COLORS.muted,
    maxWidth: rightWidth,
    lineHeight: 17,
  });
  y -= 2;
  y = drawParagraph(inside, copy.beingMadeSecond, {
    x: rightX,
    y,
    size: 11.5,
    font: sans,
    color: COLORS.muted,
    maxWidth: rightWidth,
    lineHeight: 17,
  });
  y -= 2;
  y = drawParagraph(inside, copy.withFrame.replace("{{STYLE_NAME}}", input.styleName), {
    x: rightX,
    y,
    size: 11.5,
    font: sansBold,
    color: COLORS.ink,
    maxWidth: rightWidth,
    lineHeight: 17,
  });
  if (!input.digitalOnly && input.deliveryWindowDates) {
    y -= 14;
    y = drawParagraph(inside, `Arriving: ${input.deliveryWindowDates}`, {
      x: rightX,
      y,
      size: 11,
      font: sans,
      color: COLORS.muted,
      maxWidth: rightWidth,
      lineHeight: 16,
    });
  } else {
    y -= 14;
  }
  y -= 26;
  drawParagraph(inside, `${copy.withLove}\n___________`, {
    x: rightX,
    y,
    size: 13,
    font: serifItalic,
    color: COLORS.ink,
    maxWidth: rightWidth,
    lineHeight: 20,
  });

  inside.drawText(copy.back, { x: leftX, y: 78, size: 9, font: sans, color: COLORS.muted });
  if (input.orderNumber) {
    inside.drawText(`Order ${input.orderNumber}`, { x: rightX, y: 78, size: 9, font: sans, color: COLORS.muted });
  }

  return pdf.save();
}
