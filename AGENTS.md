# Posterlab — AGENTS.md

Single source of truth for all coding agents working on `VikingKadar/posterlab`.
Shared cross-AI memory lives in **Hindsight (bank `viking`)**; repo rules and skills live here and in `.agents/skills/`.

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
