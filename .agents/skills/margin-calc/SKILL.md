---
name: margin-calc
description: Exact Posterlab unit economics (Artelo US print + Swedish Stripe USD account), pricing tiers ($99/$114/$149), and Meta CPA stop rules. Load before any pricing, offer, or budget calculation.
---

# Posterlab Unit Economics & Stop Rules

Never invent costs or margins. Use these verified baselines (planning FX: `1 USD ≈ 10 SEK`).

## Cost Structure
- **Artelo 12×16" framed (shipped to US):** `$32.54` (1-pack), `$49.54` (2-pack to same address).
- **Stripe (Swedish AB w/ USD payout account):** `3.15% + 1.80 kr (~$0.18)` for US cards (avoids 2% SEK FX fee). Add conservative `~1%` payout buffer when stress-testing.
- **Reserves (stress-test model):** `5%` refund/damage reserve + `~$4.00` per order for Nano Banana 3 previews (including non-buyers) + Topaz upscale + hosting.

## Contribution Margin Before Ads
| Tier | Price | Artelo | Stripe (~3.15%+$0.18) | Conservative Reserve (5% + $4 AI + 1% buffer) | Net Before Ads (Conservative → Optimistic) |
|---|---:|---:|---:|---:|---:|
| **Standard 12×16"** | **$99** | -$32.54 | -$3.30 | -$9.94 | **$53.22 → $59.16** |
| **+ Digital File (+$15)** | **$114** | -$32.54 | -$3.77 | -$10.84 | **$66.85 → $73.69** |
| **2-Pack (same addr)** | **$149** | -$49.54 | -$4.87 | -$12.94 | **$81.65 → $90.59** |

- **Target AOV:** `$108–$115`
- **Target CPA:** `< $35` (ROAS > 3.0)
- **Break-even CPA:** `~$53–$59` depending on bump/2-pack mix

## Budget & Hard Stop Rules (50,000 kr Total, Max 15,000 kr Initial Risk)
- **First Meta test (~Jan 15, 7 days):** 1 consolidated Sales CBO campaign, broad US, Purchase optimization, **8,000 kr** spend (~1,000–1,150 kr/day).
- **Hard Review (Jan 22, after 8,000 kr spend):**
  - **25+ orders (CPA ≤ $32):** Scale carefully.
  - **20–24 orders (CPA $33–$40):** Keep optimizing creatives & funnel.
  - **15–19 orders (CPA $42–$53):** Fix offer, bumps, or ad angles before adding spend.
  - **0–14 orders (CPA ≥ $57):** **HARD STOP.** Pause campaign and diagnose before spending more.
