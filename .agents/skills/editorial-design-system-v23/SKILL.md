---
name: editorial-design-system-v23
description: Locked Posterlab v2.3 editorial gallery design system, Tailwind v4 tokens, 390x844 mobile-first funnel, 2-decision package selector, open AI disclosure, and zero-fake-reviews trust rules.
---

# Editorial Gallery Design System (v2.3)

## Source Files in Repo
- `app/globals.css` (Tailwind v4 tokens)
- `docs/design/design-system.md`, `docs/design/art-direction.md`, `docs/design/trust-audit.md`
- `content/site-copy.json`, `content/faq-schema.json`, `templates/gift-reveal.html`

## Locked Visual Tokens
| Token | Hex | Role |
|---|---|---|
| `paper` | `#FAF9F6` | Page background |
| `linen` | `#F2EFE9` | Alternating section background |
| `wall` | `#DDD6CA` | Flat wall strictly behind framed previews |
| `rule` | `#C9C1B4` | Thin 1px hairline borders |
| `ink` | `#1C1C1C` | Primary text & **ALL primary CTA buttons** |
| `umber` | `#5A5651` | Secondary text |
| `burgundy` | `#6B2D38` | Progress line, subtle hover accent, Gift Reveal (NEVER a CTA button) |
| `error` | `#A3341F` | Error states |
| `success` | `#2F5D46` | Confirmation states |

## Typography (`next/font/google`)
- **Serif:** `Newsreader` (400, 500, 400 italic) — H1 (`36/38` mobile, `64/64` desktop), H2 (`28/31` / `40/43`), Price (`28`).
- **Sans:** `Instrument Sans` (400, 500, 600) — Body (`16/24` / `18/28`), Button (`17` 600), Small (`14/21`). Never below `14px` except original-photo caption (`11px`).

## Mobile-First UX & Trust Rules (390×844)
1. **The Page Is a Wall:** Only the portrait stands out. No AI-generated living room sofas, no fake star ratings, no fake countdown timers, no icons/shields in trust blocks.
2. **Frame Preview:** Flat `wall` background with subtle baseboard, `256px` total width on mobile (`5.5%` frame border), downward warm-brown shadow. Switch Black vs Natural Oak via pure CSS (`transition: background-color 150ms`) without reloading the image. Default `Black` (default `Natural Oak` for *The Scandinavian*). Watermark: `"POSTERLAB"` at 12% opacity tiled diagonally, never over the pet's eyes.
3. **20-Second Generation Wait:** Show the customer's own photo inside the frame immediately with burgundy progress line and copy: *"When it appears, look at the eyes first."*
4. **2-Decision Package Selector & Pricing Anchor:**
   - Pricing: `$99` (12×16" Framed), `$114` (+ Digital File, *"For your lock screen, and for Grandma"*), `$149` (2-Pack, *"One to give, one to keep"* — frame as **"The second is $50"**, NEVER *"$50 off"*), `$164` (2-Pack + Digital).
   - Gift Reveal PDF is an included benefit in the flow + confirmation email (no extra checkout screen).
5. **Open AI Disclosure & Zero Fake Reviews (Locked v2.3):**
   - Explicitly state AI portrait creation directly under the buy button (kills "is this fake?" skepticism).
   - **No manual likeness review in MVP** (solve likeness via the 150-image quality test + Zoom/Original comparison on preview screen).
   - Trust block heading: **"We're new. So see it first."** — 4 hairline rows + real smartphone photos & 10s unboxing video of Artelo proof prints.
   - Never claim `"archival"` or `"no glare, no shine"` (Artelo standard frames use acrylic glazing).
