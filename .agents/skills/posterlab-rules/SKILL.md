---
name: posterlab-rules
description: Locked Posterlab product, pricing, funnel, FTC compliance, and privacy rules for Valentine's 2027. Load before modifying any UI, copy, pricing, or checkout logic.
---

# Posterlab Locked Rules (Dec 21, 2026)

## Market & Scope
- **Phase 1 market:** 100% USA (Swedish AB). Do not add UK/EU currency, shipping, or VAT flows (UK paused due to £0 VAT threshold).
- **Valentine's 2027 cutoffs:** Soft ad launch ~Jan 15, hard review Jan 22, cautious physical cutoff Jan 28–29 (strict ~Feb 2–3). Digital + gift-reveal sales stay live through Feb 14.

## Offer & Variants
- **Prices:** `$99` framed (free US shipping), `$114` framed + digital file (+$15 bump), `$149` 2-pack (same US address).
- **Hidden fallback:** `$29` digital-only must NEVER appear on the main landing/product flow. Only trigger on exit-intent, abandoned-checkout recovery emails, or after Feb 3 physical cutoff.
- **Free Gift Reveal PDF:** Every purchase unlocks an instant printable "Your Custom Portrait Is On Its Way" gift reveal PDF.
- **Styles (exactly 3):** `The Gallery` (classic dark oil painting), `The Scandinavian` (warm-white minimalist gallery), `The Royal` (aristocratic uniform). Do not add *Dad My King* before Father's Day (June 2027).
- **Frames & Size:** Black (default) and Natural Oak. Single size: `12×16"`.

## Funnel & AI Cost Guardrails
- **No login/account** before checkout.
- **Show $99 price BEFORE upload** so non-buyers don't burn Nano Banana 3 credits.
- **Max 2 free previews** per visitor, protected by Cloudflare Turnstile + IP/session rate limiting + hard daily AI spend cap.
- **Post-purchase upscale:** Run Topaz Image Upscale strictly on the **exact approved preview** image, never regenerate a new image after payment.

## FTC & Privacy Compliance (Hard Stop)
- **Zero** fake reviews, AI-generated reviews, or AI-UGC.
- **Never** claim "hand-painted by artists" or unqualified "Made in USA". Always write **"Printed & framed in the USA"**.
- **Photo retention:** Auto-delete unpurchased uploads within **24–72 hours** and purchased uploads **30 days** post-delivery.
- **Approval gate:** Never trigger live ad spend, Stripe live charges, PR merges, or customer emails without Viking's explicit approval.
