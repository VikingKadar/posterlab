# Posterlab — Gift Reveal PDF + Email Flows

US English · v2.0 · 2026-12-21 · aligned with docs/MASTERPLAN.md v2.1
Merge fields in `{{CAPS}}`. `{{FIRST_NAME|there}}` = first name, fallback "there".
Dates and delivery windows must come from real order and fulfillment data.

---

## A · Printable Gift Reveal (PDF)

Template: `templates/gift-reveal.html` (replace `{{PORTRAIT_URL}}`, render with Playwright). One US Letter sheet, printed on one side, folded twice to 4.25×5.5". Fits a standard A2 envelope.

**Front:** You're my favorite. / *But we both know who's yours.*

**Inside left:** the approved portrait in its frame, no watermark.

**Inside right:**
> For ___________
>
> I know who really has your heart in this house.
>
> So I had them framed. A real portrait, 12 by 16 inches, on its way to our wall.
>
> You pick the spot. I'll find the hammer.
>
> *Happy Valentine's Day.*
>
> Love, ___________

**Back:** POSTERLAB / Printed & framed in the USA

**Instruction on the download page, never on the card:** Print at 100% on one side. Fold top to bottom with the print facing out, then fold left to right so "You're my favorite" is on the front.

**$29 digital-only orders** need another second paragraph, because no frame is on its way: "So I had their portrait made. This one's yours to keep."

---

## B · Abandoned Preview

Send only to people who gave their email and agreed to emails before previewing.
B2 links to the preview, so unfinished-order deletion must run at 72h, not 24h. `{{DELETE_DATE}}` = the real deletion time.

### B1 — 1 hour after preview

**Subject:** Your portrait is still here
**Preheader:** It's saved and ready to frame, for now.

> Hi {{FIRST_NAME|there}},
>
> You made something good earlier. Your preview in **{{STYLE_NAME}}** is saved and ready to frame.
>
> *[Preview image]*
>
> **$99** · 12×16" solid wood frame · Free US shipping
>
> **[ Frame My Portrait ]**
>
> Order by {{ORDER_BY_DATE}} for Valentine's delivery.
>
> — Posterlab

### B2 — 24 hours after preview (last email)

**Subject:** We'll delete your preview soon
**Preheader:** Privacy first. Here's your last chance to frame it.

> Hi {{FIRST_NAME|there}},
>
> To protect your privacy, we delete photos and previews from unfinished orders. Yours will be deleted on **{{DELETE_DATE}}**.
>
> If it's the one, frame it now:
>
> **[ Frame It — $99 ]**
>
> Not ready for a frame? Get the high-resolution digital file for **$29** and print it your way.
>
> **[ Get the Digital File — $29 ]**
>
> Either way, thanks for trying Posterlab.
>
> — Posterlab

---

## C · Order Confirmation

**Subject:** Order confirmed. It's being made.
**Preheader:** Your Gift Reveal is ready to print tonight.

> Thank you, {{FIRST_NAME}}.
> **Your portrait is in production.**
>
> Order #{{ORDER_NUMBER}}
> {{STYLE_NAME}} · 12×16" · {{FRAME_COLOR}} frame
> {{IF_DIGITAL}} + High-Resolution Digital File
> Total: {{TOTAL}}
> Arriving: **{{DELIVERY_WINDOW_DATES}}** to {{SHIP_CITY}}, {{SHIP_STATE}}
>
> **What happens next**
> 1. We print and frame it in the USA.
> 2. You get a tracking link as soon as it ships.
> 3. It arrives ready to hang.
>
> **Your Gift Reveal is ready**
> Print it, fold it, put it in an envelope. It's how they find out, even before the box shows up.
>
> **[ Download Gift Reveal (PDF) ]**
>
> {{IF_DIGITAL}} **[ Download Your Digital File ]** — link works for {{LINK_DAYS}} days.
>
> Questions? Just reply to this email.
>
> — Posterlab

---

## D · After the cutoff: Digital Pivot (masterplan v2.1)

Send from the day after `{{ORDER_BY_DATE}}` through Feb 14. Matches `post_cutoff_mode` in `content/site-copy.json`.

**Subject:** Still need a Valentine's gift? You can give it tonight.
**Preheader:** $29, in your inbox in minutes. Add the frame if you like.

> Hi {{FIRST_NAME|there}},
>
> A framed portrait won't make it by February 14 anymore. Here's how you still win the day.
>
> **Give it tonight — $29**
> Their portrait as a high-resolution digital file, plus a printable Gift Reveal. In your inbox within minutes. Print it, frame it, or make it their lock screen.
>
> **[ Get It Tonight — $29 ]**
>
> **Want it on the wall too? +$85**
> Add the framed 12×16" for $114 in total. It's printed and framed in the USA and arrives **{{POST_CUTOFF_DELIVERY_DATES}}**.
>
> **[ Get Both — $114 ]**
>
> — Posterlab

---

## Footer (every marketing email — B and D)

> Posterlab · {{COMPANY_LEGAL_NAME}} · {{COMPANY_POSTAL_ADDRESS}}
> You're getting this because you previewed a portrait at {{SITE_DOMAIN}}.
> [Unsubscribe]
