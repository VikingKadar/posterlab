# Posterlab — AGENTS.md (v2.3 Council-Locked)

Single source of truth for all coding agents working on `VikingKadar/posterlab`.
Shared cross-AI memory lives in **Hindsight (bank `viking`)**; repo rules and modular skills live here and in `.agents/skills/`.

> **STOP & READ FIRST:** Before touching code, read `docs/DEEPSEEK-START-HERE.md` and the relevant `.agents/skills/*/SKILL.md` files. Do **NOT** merge PR #3 or enable live Stripe until all P0 checks in `docs/v23/2-BLUEPRINT.md` pass.

## v2.3 Multi-AI Council Locks (22 Dec 2026 — Supersedes All Earlier Versions)

1. **Print Master & Bleed (Verified against Artelo Open API schema):**
   - Exact print file: **`3675 × 4875 px @ 300 DPI`** (`12.25" × 16.25"`, `-37.5 px` bleed). Never send `3600 × 4800`.
   - Topaz async upscale (`Upscale High Fidelity V3`, `crop_to_fill=true`). Persist `topazProcessId` before polling.
2. **FTC Paper & Frame Locks (Zero `"archival"` in Customer Copy):**
   - Artelo `MattePoster` (195 gsm) is explicitly **`Archival: No`**. The word `"archival"` is **BANNED** from all customer-facing copy (`content/`, `docs/copy/`, `templates/`, UI, emails, ads). Use `"matte gallery paper"` or `"195 gsm matte poster paper"`.
   - Never write `"no glare, no shine"` (Artelo standard frames have acrylic). Use `"wood frame"` / `"oak frame"` unless Artelo confirms solid wood in writing.
3. **Gemini Preview Lock (2K + Privacy):**
   - Model `gemini-nano-banana-3`, `aspect_ratio: "3:4"`, **`image_size: "2K"`** (`1752×2336`, `$0.0504`, ~2.1× upscale), `store: false` on every call (paid tier).
   - Atomic Redis Lua quota (`2/session`, `10/IP/day`, `$25/day` micro-USD cap) with mandatory `refundPreview()` rollback on generation failure.
   - Strip all EXIF/GPS on upload via `sharp` (`.autoOrient()`, NO `.withMetadata()`). Delete raw upload immediately after processing.
4. **Payments, Queues & Private Storage (P0 Bug Fixes):**
   - Run `assertLiveReady(process.env)` — never allow mock fallbacks when `STRIPE_SECRET_KEY` starts with `sk_live_`.
   - Persist **every** paid Stripe session (including stale browser tabs), expire old open sessions on change, and enqueue durable QStash fulfillment even on duplicate webhook deliveries.
   - Zero local `.data/` storage in production — use private Cloudflare R2 / Vercel Blob with >=7-day signed print URLs for Artelo.
5. **Hybrid Meta CAPI + PostHog Privacy:**
   - Fire Meta `Purchase` via **Hybrid** (Server CAPI immediately on Stripe payment, completely decoupled from Topaz/Artelo + Browser Pixel with identical `event_id = "purchase_" + checkoutSessionId`).
   - Track delivery/retry status separately per platform. Capture customer `fbp`, `fbc` (`fb.1.<ms>.<fbclid>`), IP, and UA at checkout (never Stripe's webhook IP).
   - Mask every customer image in PostHog Replay (`ph-no-capture` + `blockSelector`).
6. **Locked Policies & Disclosure:**
   - **Open AI disclosure** directly under the CTA button: **YES**.
   - **Manual likeness review in MVP:** **NO** (solve via 150-image quality test + Zoom/Original toggle).
   - **Unpurchased preview deletion:** **72 hours** hard access cutoff + physical purge.
   - **Cancellation hold:** **1 hour** before physical Artelo submission.
   - **Lost package replacement:** after **5 business days** without tracking movement.
   - **Digital file refund:** **7-day** refund if unopened/undownloaded.
7. **Budget & Jan 22 Decision Gate (Locked v2.3):**
   - Total risk cap: **50,000 kr** (including **20,000 kr** liquidity buffer).
   - Ad spend cap: **23,000 kr** until the first Stripe USD payout lands. Week 1 test budget: **8,000 kr** (1 campaign, 1 ad set, 5 distinct creative concepts).
   - **Jan 22 hard gate:** `0–9` purchases = **STOP**; `10–24` = **HOLD & OPTIMIZE**; `25+` = **SCALE** (only after Stripe payout lands).
8. **Locked Design System (v2.3):**
   - Colors: `#FAF9F6` (paper), `#1C1C1C` (ink & CTA), `#6B2D38` (burgundy accent — never a button).
   - Fonts: `Newsreader` + `Instrument Sans` via `next/font/google`.
   - Pricing: `$99` / `$114` / `$149` (framed as *"The second is $50"*, never *"$50 off"*) / `$164`. Gift Reveal PDF included in flow + email (no extra checkout screen).

## Modular Repo Skills (`.agents/skills/`)
Always load the relevant skill before working in its domain:
- `stripe-webhooks-idempotency` — Stripe Checkout, raw-body webhook verify, stale-tab safety, `assertLiveReady`, 1h hold
- `r2-storage-qstash-queues` — Private R2/Blob, QStash `Receiver.verify`, resumable steps, atomic Redis Lua quota, 72h purge
- `meta-capi-posthog-tracking` — Hybrid Meta CAPI + Pixel dedup, SHA-256 user_data, separate retries, `ph-no-capture` masking
- `image-pipeline-artelo-3675` — `sharp` EXIF strip, Gemini 2K `store:false`, Topaz `3675×4875`, Artelo schema & `holidayFees`
- `editorial-design-system-v23` — `#FAF9F6`/`#1C1C1C`/`#6B2D38`, Newsreader/Instrument Sans, 390×844 mobile UX, open AI disclosure
- `posterlab-rules` — core product, funnel, and privacy rules
- `cro-checklist` — Berghs mobile-first CRO checklist & funnel diagnostics
- `tracking-events` — funnel events & UTM rules
- `margin-calc` — Artelo + Swedish Stripe USD margin model & CPA rules
- `seo-geo` — GEO (40–60 word citable answers) & E-E-A-T standards

## Reference Implementation & Copy Sources
- **Tested v2.3 reference modules (67/67 passing tests):** `reference/v23/src/` and `reference/v23/tests/v23/`
- **Technical audit & blueprint:** `docs/v23/1-REVISION.md`, `docs/v23/2-BLUEPRINT.md`, `docs/v23/3-PROMPTER-OCH-TEST.md`
- **Verified GitHub research repos:** `docs/AI-RESEARCH-REPOS.md`
- **Locked US English copy (0 `archival` hits):** `content/site-copy.json`, `content/faq-schema.json`, `content/pages/*.md`, `docs/copy/*.md`, `templates/gift-reveal.html`
- **Interactive calculator & legal:** `docs/strategy/posterlab-calculator.html`, `docs/legal/ftc-claims-audit.md`, `docs/legal/jurist-fragor.md`
