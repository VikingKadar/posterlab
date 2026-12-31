# Posterlab — AGENTS.md (v2.4 Multi-AI Council Locked)

Single source of truth for all coding agents working on `VikingKadar/posterlab`.
Shared cross-AI memory lives in **Hindsight (bank `viking`)**; repo rules and modular skills live here and in `.agents/skills/`.

> **STOP & READ FIRST:** Before touching code, read `docs/DEEPSEEK-START-HERE.md` and the relevant `.agents/skills/*/SKILL.md` files. Do **NOT** merge PR #3 or enable live Stripe until all P0 checks pass.

## v2.4 Council Locks (22 Dec 2026 — Supersedes All Earlier Versions)

1. **Print Master & Bleed (Artelo Open API schema):** Exact print file **`3675 × 4875 px @ 300 DPI`** (`12.25" × 16.25"`, `-37.5 px` bleed). Topaz async upscale (`Upscale High Fidelity V3`, `crop_to_fill=true`). Persist `topazProcessId` before polling.
2. **FTC Paper & Frame Locks (Zero `"archival"` in Customer Copy):** Artelo `MattePoster` (195 gsm) is `Archival: No`. The word `"archival"` is **BANNED** from all customer-facing copy (`content/`, `docs/copy/`, `templates/`, UI, emails, ads) — use `"matte gallery paper"`. Never write `"no glare, no shine"` (acrylic glazing).
3. **Gemini 2K + Mandatory `store: false`:** Model `gemini-nano-banana-3`, `aspect_ratio: "3:4"`, **`image_size: "2K"`** (`1752×2336`, `$0.0504`, ~2.1× upscale). **Every call MUST pass `store: false`** (paid tier otherwise retains customer photos for 55 days, violating our 72-hour privacy promise). Atomic Redis Lua quota (`2/session`, `10/IP/day`, `$25/day` micro-USD) with `refundPreview()` rollback on failure. Strip EXIF/GPS via `sharp` (`.autoOrient()`, NO `.withMetadata()`).
4. **All 4 Physical Package Totals in Frontend + Backend + Stripe:** `$99` (1 framed), `$114` (1 + digital), `$149` (2-pack, *"The second is $50"*), **`$164` (2-pack + digital)** — fix the PR #3 backend bug that rejects 2-pack + digital! Digital checkbox is never pre-selected.
5. **Safari `390×664` Editorial UI & Open AI Disclosure:** Palette `#FAF9F6` (paper), `#1C1C1C` (ink & CTA), `#6B2D38` (burgundy accent — never a button); fonts `Newsreader` + `Instrument Sans`. Headline, price, CTA, and open AI disclosure MUST all be visible above Safari's bottom bar on `390×664`. **NO uppercase eyebrow labels above headlines, NO `→` arrows in buttons**, NO fake reviews, NO manual likeness review in MVP.
6. **Payments, Queues & Private Storage:** Run `assertLiveReady(process.env)` to block live Stripe (`sk_live_`) if any key is missing. Persist every paid session (including stale tabs), expire old open sessions on change, enqueue durable QStash fulfillment even on duplicate webhook deliveries. Private R2/Blob storage only (>=7-day signed print URLs).
7. **Hybrid Meta CAPI + PostHog Privacy (Exact Timestamps):**
   - `event_time` = **10-digit Unix seconds** of payment.
   - `fbc` & `fbp` `creationTime` = **13-digit milliseconds (`Date.now()`)** — fix PR #3 `tracking.ts` seconds fallback!
   - Fire Meta `Purchase` via Hybrid (Server CAPI immediately after verified Stripe payment, decoupled from Topaz/Artelo + Browser Pixel with identical `event_id`). Separate per-platform retry status (`1m/5m/15m/60m/180m/360m`). Exclude test/mock/QA/$0 orders. Mask all customer images in PostHog (`ph-no-capture` + `blockSelector`).
8. **Locked Policies:** `72 hours` hard preview deletion cutoff + purge; `1 hour` cancellation hold before Artelo submission; `5 business days` lost package replacement; `7-day` unopened digital refund.
9. **Capital Controls, Jan 22 Gate & Economic Nexus:** `50,000 kr` total (`7,000` startup, `23,000` cumulative Meta cap until settled live Stripe bank credit in AB account, `+10,000` conditional after bank reconciliation, `10,000` protected liquidity buffer). Separate cashflow check for Artelo outlays. **Jan 22 rule:** `0–9` = STOP, `10–24` = HOLD, `25+` = SCALE (requires CPA < $35, >= $0.75 contribution/click, settled Stripe cash). Automated 75% US Economic Nexus state threshold monitoring.

## Canonical Repo Skills (`.agents/skills/`)
Read the relevant skill before working in its domain:

### Core v2.4 Engineering & Operations Skills (8 Repo-Verified Skills)
1. `editorial-ui-components` — Next.js App Router + Tailwind v4 tokens, Newsreader/Instrument Sans, Safari `390×664` geometry, no AI-slop tells (eyebrows/arrows)
2. `gemini-2k-portrait-prompts` — `gemini-nano-banana-3` 2K `3:4`, mandatory `store: false`, EXIF/GPS strip, 6 modular prompt recipes, 50-photo / 150-gen quality gate
3. `mobile-cro-trust` — Mobile funnel, open AI disclosure under CTA, 2-decision picker (`$99/$114/$149/$164` frontend + backend fix), zero-review trust block
4. `hybrid-capi-attribution` — Hybrid Meta CAPI + Pixel dedup, exact 10-digit `event_time` vs 13-digit ms `fbc`/`fbp`, separate per-platform retries, PostHog `ph-no-capture` masking
5. `launch-ops-and-guardrails` — Integer-öre capital controls (`23k` cap → `+10k` after bank credit), Artelo cashflow guard, Jan 22 `0–9/10–24/25+` gate, 75% US Economic Nexus monitoring
6. `stripe-webhooks-idempotency` — Raw-body `constructEvent`, stale-tab session safety, `assertLiveReady`, 1-hour cancellation hold
7. `r2-storage-qstash-queues` — Private R2/Blob, QStash `Receiver.verify` against canonical URL, resumable fulfillment steps, atomic Redis Lua quota, 72h hard cutoff + purge
8. `image-pipeline-artelo-3675` — `sharp` EXIF strip, Topaz async `3675×4875 @ 300 DPI`, Artelo Open API schema, `holidayFees`, `MattePoster` NOT archival

### Baseline Strategy & Funnel Reference Skills
- `posterlab-rules`, `cro-checklist`, `tracking-events`, `margin-calc`, `seo-geo` (where any older detail conflicts with v2.4, the 8 v2.4 skills above win).

## Status · 2026-12-31

- Review 07 is ready for owner testing on the draft branch. Payment holds, saved totals, retryable photo cleanup, advertising safeguards and read-only collection pages have local coverage. See [verification and operational limits](docs/review/07-verification.md).
- No approval for live payments, tracking, customer uploads, ads or deployment. The three collection routes outside local test mode are galleries only. No launch phase has been signed off.
