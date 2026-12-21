# Posterlab — AGENTS.md

Single source of truth for all coding agents working on `VikingKadar/posterlab`.
Shared cross-AI memory lives in **Hindsight (bank `viking`)**; repo rules and skills live here and in `.agents/skills/`.

## v2.2 Pre-Build Locks (P0/P1/P2) — låsta 21 dec 2026

Dessa krav går före allt annat i detta dokument vid konflikt.

1. **P0 Server-side attribuering:** Spara first-touch + last-touch (`fbclid`, `_fbc`, `_fbp`, `gclid`, alla `utm_*`) server-side, kopplat till `preview_id` och `order_id` — inte bara `sessionStorage`. `event_id` ska vara deterministiskt (t.ex. härlett från Stripe `checkout.session.id` + eventnamn) så samma värde återanvänds vid webhook-retries. 100 % registrerade betalningar ≠ 100 % korrekt attribuering.
2. **P0 Återställning i `/create`:** Varje session får ett unikt `preview_id` med säker (signerad, ej gissningsbar) återställnings-URL. Båda genererade previews, vald ram och paket sparas och återställs efter omladdning, tappad Instagram-webbläsare och avbruten Stripe Checkout (inom 24–72h lagringsfönstret). Misslyckade AI-genereringar drar ALDRIG av från kvoten på 2 previews.
3. **P0 Uppdelade preview-event:** `preview_requested` (generering startad), `preview_generated` (server-side, bild klar), `preview_viewed` (klient, faktiskt renderad för kunden) och `preview_failed` (timeout/fel). `landing_view` skickas en gång per relevant session; upprepningsbara event som `variant_changed` skickas vid varje ändring.
4. **P1 Tvåpack MVP:** Samma motiv, samma ram, samma US-adress = **$149** (**$164** med `+$15` digital fil). Flerdjurs-/flerramskonfigurator skjuts till Fas 2.
5. **P2 SEO-hygien:** Uttrycklig `noindex` på `/create` (även utan query-parametrar). De 5 SEO-landningssidorna (`/styles/*`, `/custom-dog-portrait`, `/custom-cat-portrait`) får unika hund- resp. kattfotoguider, stilspecifika FAQ:er och internlänkning mellan djurslag och stilar. Inget antagande om omedelbar indexering eller $0 CPA.

### Verifieringsflaggor från Claude (öppna före launch)
- GDPR gäller svenskt AB även för US-kunder — `privacy.md` är GDPR-först; juristgranskning krävs före launch (även `terms.md`).
- "Never used for AI training" kräver betald Google Gemini API-nivå (raden visas bara om det stämmer).
- Tryckfilsupplösning 12×16": `3600×4800 px` vs `3675×4875 px` (1/8" utfall) — fastställs mot Artelos krav vid provtrycksbeställning.
- MVP: 1 husdjur per porträtt — bekräftas.
- 3 policydefaults bekräftas: avbeställningsfönster, ersättning vid försvunnet paket, ingen återbetalning på levererade digitala filer.
- Antagna FTC-formuleringar: "archival matte paper" (inte "museum-grade") och "oil-painting style" (inte "oil painting").

## Locked Business & Product Facts (Dec 21, 2026)
- **Entity & Market:** Swedish AB selling **100% to USA** in Phase 1 (UK paused due to UK VAT from £0).
- **Valentine's 2027 Timeline:** Soft ad launch ~Jan 15, hard review Jan 22, cautious physical cutoff Jan 28–29 (strict ~Feb 2–3), digital/gift-reveal sales continue through Feb 14.
- **Tech Stack:** Next.js (Vercel) + Stripe Checkout connected to a **USD account** (avoids 2% SEK FX fee; ~3.15% + 1.80 kr US card fee).
- **Fulfillment:** Artelo print-on-demand in USA — 12×16" framed: **$32.54 shipped**, 2-pack (same address): **$49.54 shipped**.
- **AI Pipeline:** Nano Banana 3 (1K watermarked preview) → post-purchase Topaz Image Upscale on the **exact approved preview**. Guarded by Cloudflare Turnstile + IP/session rate limits + daily AI spend cap.
- **Analytics:** PostHog + Meta Pixel + Meta Conversions API (CAPI) server-side with `event_id` deduplication.

## Pricing, Offer & Variants
- **$99** — 12×16" framed portrait, free US shipping.
- **$114** — Framed + high-res digital file (**+$15** order bump).
- **$149** — 2-pack framed (same US shipping address).
- **$29 digital-only** — **NEVER shown upfront**. Only on exit-intent, abandoned-checkout email recovery, or after Feb 3 physical cutoff.
- **Free Instant Gift Reveal PDF:** Generated immediately post-purchase so gift buyers have something to print/present right away.
- **Styles (exactly 3 for Valentine's):**
  1. *The Gallery* — classic dark oil painting
  2. *The Scandinavian* — warm-white minimalist gallery
  3. *The Royal* — aristocratic uniform
  *(Save "Dad My King" for Father's Day, June 2027.)*
- **Frames (2):** Black (default) and Natural Oak. **Single size:** 12×16".

## Funnel & Non-Negotiable Rules
- **No account required before purchase.**
- **Show the $99 price BEFORE photo upload** (filters non-buyers and protects AI credits).
- **Max 2 free previews per visitor.**
- **4-step mobile-first flow:**
  1. Pick style (ad landing URLs pre-select style via query param).
  2. Upload photo (visual good/bad photo guide + HEIC support).
  3. Instant watermarked preview in live Black/Oak frame toggle.
  4. Order bumps (+$15 digital file / 2-pack) + Stripe Express Checkout (Apple Pay, Google Pay, Link).
- **FTC & Privacy Compliance:**
  - **0 fake or AI-generated reviews**, **0 AI-UGC**.
  - Never write "hand-painted by artists".
  - Write **"Printed & framed in the USA"** (never unqualified "Made in USA").
  - Auto-delete customer photos: **24–72h** if unpurchased, **30 days** post-delivery.
- **Approval Gate:** Never spend money, launch ads, merge PRs, or email customers without Viking's explicit OK.

## 8 Canonical Tracking Events
1. `landing_view` → Meta `PageView` (+ store `utm_*` & `fbclid` in `sessionStorage`)
2. `style_selected` → Meta `ViewContent`
3. `photo_upload_started`
4. `photo_uploaded`
5. `preview_generated` → Meta custom `PreviewGenerated` (+ `load_time_ms`)
6. `variant_changed`
7. `checkout_started` → Meta `InitiateCheckout`
8. `order_completed` → Meta `Purchase` (server-side via Stripe webhook only)

## 4-AI Operating Model
- **Grok Bot (`@Karl`, `@Posterlab`, `@Annonser & Kreativt`, `@Artphoto`):** 24/7 project lead, research, Higgsfield/Canva ads, Gmail/Calendar, Stripe/Artelo/PostHog monitoring, keeps Hindsight updated.
- **DeepSeek Harness (`dsh` on Windows PC, `deepseek-flash` default w/ vision + `deepseek-v4-pro` for hard backend):** Primary coder in this repo — funnel, Stripe, tracking, UI screenshot fixes, tests.
- **ChatGPT (Astra 6.3):** Strategist & devil's advocate — margin/pricing stress-tests, conversion analysis, new product angles (e.g., B2B realtor house portraits post-Valentine's).
- **Claude:** US English copywriter (site copy, ad hooks, emails, gift-reveal PDF) & second-opinion code/architecture reviewer.

## Repo Skills (`.agents/skills/`)
Read the relevant skill before working in its domain:
- `posterlab-rules` — locked product, pricing, funnel, FTC, and privacy rules
- `cro-checklist` — Berghs mobile-first CRO checklist & funnel diagnostics
- `tracking-events` — 8 events, PostHog + Meta Pixel/CAPI dedup, Berghs UTM rules
- `margin-calc` — Artelo + Swedish Stripe USD margin model & Meta CPA stop rules
- `seo-geo` — Berghs GEO (40–60 word citable answers) & E-E-A-T standards

## v2.1 Locked Updates (Dec 21, 2026 — Claude + ChatGPT Astra 6.3 sync)
- **Ready US English copy:** Use `content/site-copy.json` (all site copy) and `content/faq-schema.json` (8 GEO FAQs, FAQPage JSON-LD) as the source of truth for UI text. Ad hooks: `docs/copy/meta-ads.md`. Gift Reveal PDF + emails: `docs/copy/gift-reveal-and-emails.md`.
- **FTC check before shipping:** Verify Artelo's 12×16" Black / Natural Oak frame material. Only keep "solid wood frame" if Artelo confirms solid wood; otherwise write "wood frame".
- **2-pack savings = $49** ($99×2 = $198 vs $149; the second frame costs +$50). Never write "$50 off".
- **Internal CVR target: 4% visit→purchase** at $1.20 CPC (~90% click-to-visit → ~$1.33 per visit). **Contribution per Click** is a primary KPI.
- **Week-1 cashflow check:** 25–40 orders = ~8,560–13,696 kr Artelo spend. Verify the Stripe USD payout cycle before scaling past the 10,000 kr buffer.
- **Post-cutoff test (Feb 4–14):** Digital-to-Physical Upgrade ($29 + $85 = $114, ~$66.67 combined contribution). $29 digital-only stays strictly out of the main pre-cutoff flow.
- **Optimization priority #1:** Ad creative & CPA ($1 lower CPA ≈ 1,000 kr per 100 orders), then preview→purchase, then 2-pack, then digital bump.
- Strategy tools: `docs/strategy/posterlab-calculator.html` (interactive margin/AI-cost/decision calculator).
