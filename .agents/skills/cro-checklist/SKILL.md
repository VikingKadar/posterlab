---
name: cro-checklist
description: Berghs Growth Marketing CRO checklist and funnel diagnostics for Posterlab's 4-step mobile-first flow. Load before designing or reviewing landing pages, upload steps, or checkout UI.
---

# Posterlab CRO Checklist (Berghs + Mobile-First)

## Core Berghs CRO Pillars
1. **Ad-to-Page Relevance:** Pre-select the exact style shown in the Meta ad via URL param (e.g., `?style=gallery`). Match hero visual and headline to the gift-buyer angle.
2. **Clear Single CTA:** One primary action per viewport. Above the fold on mobile (390×844): headline, real physical framed photo, `$99 · Free US Shipping`, and primary CTA (`Preview Your Pet Free`).
3. **Mobile-First 4-Step Flow:**
   - Step 1: Pick style (3 cards max, pre-selected from ad).
   - Step 2: Upload photo — clear visual good/bad photo guide, native iOS/Android camera picker, **HEIC support** converted cleanly.
   - Step 3: Instant (~15s) watermarked preview inside live Black / Oak frame switcher with real room/frame scale.
   - Step 4: Order bumps (+$15 digital file, $149 2-pack) → Stripe Express Checkout (**Apple Pay, Google Pay, Link** prioritized).
4. **Speed & Load Time:** Target LCP < 2.5s on 4G mobile. Compress static gallery images (WebP/AVIF), lazy-load below-the-fold sections, show progressive status during ~15s preview generation.
5. **Simple Navigation:** No bloated header/footer links in the funnel. Keep the user moving forward without distractions.
6. **Trust & Friction Removal:**
   - Clear shipping window + Valentine's cutoff badge + "Free Instant Printable Gift Reveal PDF".
   - Real photos of physical Artelo sample prints (zero mockups pretending to be customer photos, zero fake reviews).
   - Transparent return/damage replacement policy and photo auto-deletion notice near upload.

## Funnel Benchmarks & Berghs Diagnostics
| Metric | Target | Red Flag | Likely Root Cause |
|---|---|---|---|
| Outbound CTR | > 2% | < 1% | Creative / hook / relevance issue |
| Visit → Preview | > 30% | < 15% | Weak hero, unclear price/value, upload friction |
| Preview → Purchase | > 10% | < 5% | Preview quality, frame visual, trust or checkout friction |
| Visit → Purchase | > 3% | < 2% | Overall CRO bottleneck — inspect PostHog/Clarity recordings |
| ROAS | > 3.0 | < 2.0 | Offer, margin, AOV, or audience problem |

Always verify funnel drop-offs with session recordings/heatmaps (PostHog / Clarity) before redesigning.
