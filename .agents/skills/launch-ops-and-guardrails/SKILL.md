---
name: launch-ops-and-guardrails
description: Run Posterlab v2.3 launch reviews for US paid acquisition, January 22 purchase gates, SEK 23000 cumulative ad cap until first Stripe bank credit, week 1–4 pacing, cash protection, GrowthBook exposures and automated Economic Nexus monitoring.
---

# Posterlab · Launch operations, Jan 15 – Feb 14, 2027

Read AGENTS.md, margin-calc, tracking-events and hybrid-capi-attribution. Apply the owner's revised Jan 22 rule below instead of the legacy 0–14 / 15–19 / 20–24 policy. Report any conflicting instructions. This is a specification and runbook. Do not spend, launch, change live budgets, register for tax, email third parties or merge without the owner's authorization. Automated guardrails can recommend a pause or block an increase. Live mutations require explicit authority.

## Capital controls

- Total SEK 50,000. Startup SEK 7,000, total Meta ceiling SEK 33,000, protected liquidity SEK 10,000. Initial validation exposure = 7,000 + 8,000 = 15,000. Never double count a subscription already expensed.
- Until a genuine live Stripe sales payout is matched to a settled, spendable credit in the AB bank account, **cumulative** Meta spend plus outstanding ad commitments must stay at or below SEK 23,000. This includes the first 8,000 across all campaigns. A submitted, scheduled, pending or Stripe-only paid status, a test payout or expected revenue does not unlock cash.
- Record payout ID, masked bank reconciliation reference, amount, settlement currency, timestamp and reviewer. Unknown, failed, reversed or unreconciled → keep or reinstate the lower ceiling. If already above it, freeze further spending and alert. After confirmation the ceiling can rise to 33,000, never by more than 10,000. A small first credit does not imply enough cash for scaling.
- Before first credit the unspent 10,000 of the ad envelope joins the 10,000 fulfillment buffer. Reserve for obligations through the next confirmed credit. Do not use the protected money for advertising.
- Use integer öre for limits. Normalize Meta account currency to SEK, conservatively reserve for FX drift and reporting lag. Store actual USD/SEK observations and source time. Planning only: 10 SEK/USD. Dates use the recorded Meta account timezone for seven full ad days, reported alongside Europe/Stockholm. Do not mix partial days.
- On every proposed change and at least hourly, reconcile ad-account spend plus authorized undelivered commitments across all campaigns. Do not count the same delivered amount twice. Serialize budget approvals. Use a platform-enforced remaining lifetime or account limit where supported and isolate unrelated campaigns. A daily average or polling alone cannot guarantee a hard cap. Block increases if spend or bank data is stale.

```text
cap = 33000 if first_live_bank_credit_reconciled else 23000
room = max(0, cap - cumulative_delivered_ads - outstanding_ad_commitments)
available = liquid_bank_funds - unpaid_ads - unpaid_startup - other_due_costs
cash_room = max(0, available - max(10000, uncovered_fulfillment_until_next_credit))
new_authorization = min(room, cash_room, uncommitted_period_allowance, owner_approved_room)
```

Deduct paid costs only through the bank balance. Include scheduled ads and incurred but not yet billed ads once in unpaid_ads. Forecast fulfillment for accepted unpaid-to-Artelo orders AND the proposed traffic. Until first bank credit assume no further receipts. If forecast has no defensible horizon or no safe authorization, hold. The reserve may pay Artelo. It cannot authorize further ads when depleted.

Artelo forecast = (32.54 × singles + 49.54 × pairs) × actual SEK/USD plus known extras. Use a high-volume scenario, e.g. $20 CPA alongside $35, and actual pair share. At 10% pairs and FX 10, mean SEK 342.40/order. 25/40/60 orders imply SEK 8,560 / 13,696 / 20,544. At $32 CPA, SEK 23,000 could buy about 72 orders costing SEK 24,653. Even the combined 20,000 buffer can fail. The ceiling is never a spend target.

## Calendar and gates

Suggested maximums after GREEN. Exact amounts are SEK. Preserve one consolidated US Sales campaign with Purchase optimization and five distinct opening concepts. Separate digital and physical budget controls only when required. Never accelerate to recover missed spend.

| Flight | Days | Framed per day | Digital per day | Period | Cumulative |
|---|---:|---:|---:|---:|---:|
| W1 Jan 15–21 | 7 | 1143 × 6 then 1142 | 0 | 8000 | 8000 |
| W2 Jan 22–24 | 3 | 1200 | 0 | 3600 | 11600 |
| W2 Jan 25–28 | 4 | 1450 | 0 | 5800 | 17400 |
| W3 Jan 29–31 | 3 | 1400 | 0 | 4200 | 21600 |
| W3 Feb 1–3 | 3 | 1000 | 0 | 3000 | 24600 |
| W3 Feb 4 | 1 | 720 | 180 | 900 | 25500 |
| W4 Feb 5–7 | 3 | 720 | 180 | 2700 | 28200 |
| W4 Feb 8–11 | 4 | 450 | 300 | 3000 | 31200 |
| Close Feb 12–14 | 3 | 180 | 420 | 1800 | 33000 |

With no payout and all other gates passed, only 1,400 remains after Jan 31. Feb 1 max 1,000, Feb 2 max 400, then zero. When reserving a flight, clip its entire planned commitment upfront. A 3,000 commitment on Feb 1 is forbidden at that point.

### Jan 22 · 15-minute decision

**0–5 min.** Close the Jan 15–21 cohort. Match paid Stripe Sessions to the durable order table. Define N as distinct real paid physical first orders attributed to the test by the frozen deterministic rule below. One two-pack = one order. Exclude test, internal, unpaid, free, canceled, duplicate, fully refunded, standalone digital and upgrade-only transactions. Keep partial refunds and disputes as explicit adjustments. Show all-store, unknown and Meta-reported counts alongside N. Do not use pixel totals as finance totals.

Pilot attribution convention: last eligible non-direct touch is a tagged Meta test click in the seven-day test period, purchase within seven days of click, observed by the review timestamp. Freeze the Jan 22 snapshot and restate lagged conversions separately at +24h, +72h and final maturity. Do not overwrite the original decision. Unmatched or disputed counts that could alter a gate prevent escalation. Never buy extra clicks just to fix measurement.

**5–10 min.** Use actual settled costs when available. Convert spend to USD per day. CPA = spend USD / N, undefined at zero. AOV uses physical merchandise net of discounts, before sales tax. Contribution = net merchandise less print, shipping, fees, AI including nonbuyers, allocated drift and uncovered claims. Do not double charge reserves and realized costs for the same losses. Net per outbound click = (cohort contribution − spend) / outbound clicks. Show FX rate and order mix. $107.75 AOV, $59.47 contribution and $35 CPA are planning references.

**10–15 min.** Apply at the 8,000 test close. Before that, report provisional or pause for defects. Do not overspend to complete an incomplete test.

| N | Decision | Next action |
|---|---|---|
| 0–9 | STOP | No new spend. Diagnose payment, preview, offer, traffic and attribution. A restart needs a new review. |
| 10–24 | HOLD | No automatic W2 release or budget increase. Preserve evidence, reconcile late orders and correct the largest leak. Any separately approved continuation stays at or below W1 pace and all caps. |
| 25+ | SCALE ELIGIBLE | Release only the next planned tranche when physical CPA < $35, net per outbound click ≥ $0.75, payment reconciliation and cash tests pass. Otherwise hold with named reason. |

At FX 10, 9 / 10 / 24 / 25 purchases give CPA $88.89 / $80 / $33.33 / $32. HOLD at 10 sales does not authorize repeating an $80 CPA. STOP and cash blocks take priority. Recheck mature 72h results before each increase. With a material deterioration or unresolved technical failure pause the affected route. Never count future upgrades to justify present losses.

After Jan 28–29 check address-specific delivery evidence. After Feb 3 sell the framed order with immediate printable reveal and later physical delivery. Test $29 digital with optional $85 upgrade on the same approved art. Count that buyer once. Compare realized net contribution per ad SEK by original cohort, with consistent observation windows. Reallocate toward digital only when positive and stronger. Keep unspent money if both lose.

### GrowthBook experiment discipline

Define the hypothesis, exposure event, randomization unit, stable permitted ID, primary metric, guardrails, MDE, sample size, observation window and stopping rule before exposure. Log a single exposure per subject/experiment/version when the assigned experience is actually shown. Use SDK assignment callbacks with an exposure check and durable deduplication across reloads. Preserve variant through checkout. Exclude staff, test and bot sessions. Check sample-ratio mismatch, missing IDs and crossovers before analysis.

Use contribution per eligible exposed visitor as a primary commercial metric, purchase rate as secondary, with latency, preview cost, failed payments and refunds as guardrails. At 25 orders report descriptive results only. Do not declare an A/B winner from the operational gates or from Meta's uneven ad delivery.

## Economic Nexus · automatic monitoring contract

Scope: economic thresholds for remote sellers, not an opinion on nexus or authorization to collect tax. A physical presence, inventory, employees or fulfillment relationship needs separate review independent of the warning. Keep tax facts independent of marketing consent and campaign attribution.

1. At each verified real sale persist an immutable fact in the same transaction or durable outbox. Include all channels and customer types of the same legal seller, including B2B, manual and organic orders. Import other channels daily with source IDs. Reconcile imports to settlements. Exclude sandbox, mocks and duplicates. Review internal live charges with finance rather than silently deleting them.
2. Store legal_entity, source, source_order_id, transaction_id, line_id, adjustment_id, sale_at_utc, jurisdiction_date, country, destination_state, location_evidence, channel, marketplace status, product_tax_class, quantity, gross merchandise, discounts, shipping, tax collected, net and refund cents USD, exemption evidence reference, rule version and source timestamp. Keep PII out of the analytics log. Use ship-to for physical orders. For digital-only determine sourcing under the applicable rule. Never substitute IP or a default state. Queue missing/ambiguous evidence and surface it daily.
3. Enforce unique (entity, source, transaction_id, line_id, adjustment_id) with a non-null original-sale sentinel. Keep append-only refunds, cancellations, returns and corrections. A pair counts as one transaction, not two. A paid upgrade may be a separate taxable transaction even though it is not a second marketing acquisition. Link records and obey jurisdiction rules. Never subtract all refunds, taxes or marketplace volume globally.
4. Maintain effective-dated rules covering 50 states and DC plus applicable local exceptions. Each rule needs authority URL, verified_at, effective_from/to, sales basis, exempt and marketplace treatment, physical versus digital classification, period, timezone, amount and count comparators, AND/OR operator and registration deadline logic. Unverified or stale rules must show REVIEW, never a green zero. Load approved rules before go-live. Keep historical versions when recomputing.
5. Recompute affected windows on each durable fact, correction and scheduled daily rollover. Run nightly reconciliation and monthly authority checks. Use consecutive completed calendar months where required, not an arbitrary 365-day window. Evaluate current and prior years separately. Keep forecast windows separate from legal evaluation windows.
6. Write an internal incident at 75% of ANY applicable dimension even for AND states. Compute exact cents with integer arithmetic: 4 × actual ≥ 3 × threshold. Round counts up. Use authoritative strict or inclusive comparators and AND/OR only for the actual threshold. Do not infer tax liability from an early warning. Do not auto-enable tax collection.
7. Emit once per (entity, jurisdiction, rule_version, window, dimension, level) with observed value, threshold, period, evidence URL, calculation time, owner and status. Levels WATCH75, THRESHOLD_REVIEW and DATA_GAP. Duplicate deliveries must not spam. Escalate an actual crossing immediately even if a 75% alert exists. Preserve acknowledged alerts and audit corrections. Route to internal dashboard pending approved notification channels.

### Verified examples to seed rule review · checked 2026-12-22

| Jurisdiction | Economic test for stated sales basis | Early warning |
|---|---|---|
| [FL](https://floridarevenue.com/taxes/taxesfees/Pages/sales_tax.aspx) | Taxable remote sales > $100,000 previous calendar year. Show current year as forecast. | $75,000 |
| [KY](https://taxanswers.ky.gov/Sales-and-Excise-Taxes/Pages/Remote-Retailers-Marketplace-Providers-FAQs.aspx) | Gross receipts > $100,000 current or prior calendar year. No 200-count limb from Aug 1, 2026. | $75,000 |
| [CA](https://cdtfa.ca.gov/formspubs/pub73.pdf) | Combined tangible sales including related persons > $500,000 current or prior calendar year. | $375,000 |
| [NY](https://www.tax.ny.gov/pubs_and_bulls/publications/sales/nexus.htm) | > $500,000 tangible receipts AND > 100 sales in preceding four completed NY sales-tax quarters, starting Mar, Jun, Sep and Dec. | $375,000 OR 75 sales |

This table is a seed, not a complete rule database. See the [state directory](https://www.salestaxinstitute.com/resources/economic-nexus-state-guide) and validate each relevant rule with its authority. Where an applicable rule has a 200-transaction threshold, alert at 150. A state may use different rules for registration, attribution of sales and tax collection.

### Dry-run acceptance

- Test N = 0, 9, 10, 24, 25 and 40, plus 25 with insufficient cash. Pending payout at 22,600 spend and 300 outstanding → at most 100 additional SEK. Confirmed and reconciled → at most 10,100 before the other gates.
- Test identical webhook delivery three times, a split shipment, two-pack, digital-only without sourcing, an $85 upgrade and an adjustment after year-end. Replay must reproduce the same balances and alerts.
- At $74,999.99 on a $100k rule → no warning. At $75,000 → one WATCH75. KY 200 sales at $20k in 2027 → no count warning. NY $500,001 and 100 transactions → no full crossing. At 101 and the same qualifying revenue → THRESHOLD_REVIEW. Missing states → DATA_GAP.
- Return a dated decision report with spend, commitments, payout evidence, available cash, order count, CPA, contribution per click, payout cap, allowable new SEK, experiment status, jurisdiction alerts and one named next action. Never claim jobs, alerts or budget changes are live based on this document alone.

## Pinned source audit · 2026-12-22

- [woocommerce/woocommerce / OrderAttributionController.php](https://github.com/woocommerce/woocommerce/blob/d185efada5b2e0a075d442d6e8c22ca609d0109c/plugins/woocommerce/src/Internal/Orders/OrderAttributionController.php) — consent-aware order source and campaign metadata. Tax rules are independent.
- [growthbook/growthbook / GrowthBook.ts](https://github.com/growthbook/growthbook/blob/89cabe46ef9c4fe6530140dc65426337c3f4235c/packages/sdk-js/src/GrowthBook.ts) — tracked assignments and callback wiring.
- [growthbook/growthbook / core.ts](https://github.com/growthbook/growthbook/blob/89cabe46ef9c4fe6530140dc65426337c3f4235c/packages/sdk-js/src/core.ts) — duplicate exposure protection within the SDK.
- [dj-stripe/dj-stripe / core.py](https://github.com/dj-stripe/dj-stripe/blob/dd8708122446ed2bbe49b63bb4b8a3bd1e5b5a9e/djstripe/models/core.py) — transaction and duplicate-event handling for replay-safe operational facts.
