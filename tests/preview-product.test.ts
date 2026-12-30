import { describe, it, expect } from "vitest";
import { DEFAULT_ORDER_SELECTION, parseOrderSelection, quoteOrder, type OrderSelection } from "@/lib/product";
import { previewChoice } from "@/lib/preview-choice";
import { buildOrderConfirmationEmail } from "@/lib/email";
import { buildGiftRevealPdf } from "@/lib/gift-reveal";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import type { PreviewJob } from "@/lib/types";

describe("preview choices after a file-only offer",()=>{
  it("confirms a download without promising frames or a shipped package", async () => {
    const selection = parseOrderSelection({ digitalOnly: true });
    const job = { id: "a".repeat(32), styleId: "gallery", checkout: { selection } } as PreviewJob;
    const email = buildOrderConfirmationEmail(job);
    for (const message of [email.html, email.text]) {
      expect(message).toContain("Digital portrait file");
      expect(message).toContain("$29");
      expect(message).not.toMatch(/framed|estimated arrival|are ready on/i);
    }
    const previewBytes = await sharp({ create: { width: 90, height: 120, channels: 3, background: "white" } }).png().toBuffer();
    const gift = await buildGiftRevealPdf({ styleName: "The Gallery", ...selection, deliveryWindowDates: "Jan 1", previewBytes });
    const pdf = await PDFDocument.load(gift);
    expect(pdf.getSubject()).toBe("Your digital portrait");
    expect(pdf.getPageCount()).toBe(2);
  });
  for (const frame of ["black","oak"] as const) {
    for (const pack of ["single","two_pack"] as const) {
      const current: OrderSelection = { frame, pack, digitalBump:true };
      it("preserves a file checkout and returns to " + frame + " " + pack + " even when reselecting it",()=>{
        const file = previewChoice(current,{digitalOnly:true});
        expect(file.digitalBump).toBe(false);
        expect(quoteOrder(file)).toMatchObject({valueDollars:29,frameCount:0});
        for (const choice of [{frame},{pack},{digitalBump:true},{digitalOnly:false}] as const) {
          const physical=previewChoice(file,choice);
          const quote=quoteOrder(physical);
          expect(physical.digitalOnly).toBe(false);
          expect(quote.frameCount).toBe(pack==="single"?1:2);
          expect(quote.valueDollars).toBe((pack==="single"?99:149)+("digitalBump" in choice?15:0));
          expect(parseOrderSelection(JSON.parse(JSON.stringify(physical)))).toEqual(quote.selection);
        }
      });
    }
  }
  it("can resume a stored digital-only session and submit two natural oak frames plus one file",()=>{
    const initial = parseOrderSelection({...DEFAULT_ORDER_SELECTION,digitalOnly:true});
    const oak=previewChoice(initial,{frame:"oak"});
    const two=previewChoice(oak,{pack:"two_pack"});
    const plus=previewChoice(two,{digitalBump:true});
    expect([initial,oak,two,plus].map(s=>quoteOrder(s).valueDollars)).toEqual([29,99,149,164]);
    expect(quoteOrder(plus)).toMatchObject({frameCount:2,selection:{frame:"oak",pack:"two_pack",digitalOnly:false,digitalBump:true}});
    expect(quoteOrder(previewChoice(plus,{digitalOnly:true})).lines.map(l=>l.id)).toEqual(["digital"]);
  });
});
