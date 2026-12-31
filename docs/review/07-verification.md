# Review 07 · Local verification

The three collection URLs now serve read-only examples outside the isolated test shop. The live switches remain off. No deployment, real order or budget increase is part of this review.

## How to verify

1. From a clean checkout without credentials run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. The final default test run passed 438 tests in 45 files. The separate Redis suite did not run. Its setup flushes Redis, so only use a disposable, isolated instance for that suite.
2. Start the regular build locally with `npm run start -- --hostname 127.0.0.1 --port 3297`. Check /for-pets, /for-men and /pet-memorial-portrait at 390 × 664. Each responds with HTTP 200, noindex, a unique heading and five labeled examples. Check group switching, reload, help, privacy settings and the absence of an upload or checkout prompt in the gallery. The contact page must not encourage a second payment.
3. Separately run `npm run store:local` on port 3282 in a clean checkout. Each collection should still offer five choices and a test example. Only use synthetic data.
4. See tests/paid-queue.test.ts and tests/reconcile-payment.test.ts for signed fixtures, delayed payments, retries, concurrent conflicting totals, stale prices, duplicate sessions, wrong currency, missing references, the no-print rule and recovery after partial failure. Tests use synthetic provider replies. See tests/receipt-price.test.ts for the saved gross amount in both email formats and the restricted receipt endpoint.
5. See tests/cleanup-recovery.test.ts for partial removal, retry, lost acknowledgment, concurrency, digital delivery and suppression of private provider errors. See tests/launch-ops.test.ts for the 25-order threshold, missing evidence, zero CPA and invalid cash inputs.

## Payment review is an operational queue

- Reconcile authorized, paid sessions against the actual processor report. In Redis, payment-holds indexes session keys with records under payment-hold:<session>. For local development only, records are under the private data directory in payment-holds. Also check paidSessions marked needsReview for distinct secondary payments. Never copy session IDs, links or receipt details into analytics, tickets, logs or pull requests.
- A signature-verified anomaly returns a non-success response and is held outside the fulfillment ledger. Duplicate notifications can recur. An unavailable store must fail for retry. A hold is not a refund. Never release a held payment by blindly replaying it. Compare the original server quote and selection, underlying payment reference, currency, tax, shipping, amount received, existing production and any reversal. Verify settlement separately. A human must reconcile ambiguous payments before changing their status.
- A checkout remembers up to 20 superseded quotes without the old URLs or permissions. A historical price needs matching server evidence. Legacy stale checkouts with no snapshot are checked against the current catalog. This release accounts for explicitly itemized additive US tax and shipping. It does not configure tax rates, discounts, inclusive taxes or shipping options. The printer receives the merchandise subtotal under the existing contract. Its handling of file add-ons still needs verification.
- Daily cleanup can lag access expiration. Count failed files, failed jobs, held jobs and overdue uncollected digital purchases. Review exceptions manually. Do not promise external deletion. The digital retention clock starts when the server serves the first authorized full JPEG, not on payment, PDF, HEAD or prefetch. Server delivery is not proof of a saved download.
- Budget rules are decision helpers. No ad account is linked by this change. A positive result requires separate owner authorization and sufficient liquidity.

The Stripe references used were the [Checkout Session object](https://docs.stripe.com/api/checkout/sessions/object), [metadata](https://docs.stripe.com/metadata), [fulfillment guidance](https://docs.stripe.com/checkout/fulfillment) and [webhook documentation](https://docs.stripe.com/webhooks).
