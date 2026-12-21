---
name: hybrid-capi-attribution
description: Implement, review or troubleshoot Posterlab v2.3 Stripe-paid Purchase, hybrid Meta Pixel and Conversions API deduplication, first and last touch, PostHog Next.js identity, platform retries, test isolation and EMQ diagnostics.
---

# One paid order, one logical conversion

Use for the US Next.js App Router store. Read AGENTS.md, tracking-events, src/app/api/stripe/webhook/route.ts, src/lib/stripe-checkout.ts, tracking.ts and fulfillment.ts on the target branch. Reconcile stale server-only instructions with the owner's explicit hybrid brief. Keep order accounting independent of analytics permission or delivery. Never enable live orders, spending or customer emails while implementing this skill.

## Fix these known failure paths first

On feat/locked-valentine-2027 at review, fbcFromFbclid falls back to seconds, maybeSendOrderCompleted runs after Artelo, and a shared sentAt can be written even when dispatchTrackingEvent returns failed or skipped. The webhook accepts two Checkout events and the downstream check also allows no_payment_required. Preserve signature checks and product validation. Move conversion creation to the verified paid transition. Remove any second emitter in fulfillment. Never let a successful print stand in for proof of payment.

## 1. Capture the admissible attribution context

1. On the first eligible landing, issue an opaque first-party visitor ID and record consent state, capture time, sanitized landing path, referrer host, utm_source, utm_medium, utm_campaign, utm_content, utm_term and eligible click IDs. Use server storage and a signed session reference. No tracking identifiers when permission is absent. Never let a browser choose order ownership.
2. Keep first_touch immutable for that visitor within the approved retention period. Update last_non_direct_touch only on a new valid external source. Preserve through internal navigation, refresh, return from Stripe and preview recovery. Do not copy old UTMs onto internal links. Keep paid attribution and Meta-reported attribution as distinct fields. No deterministic cross-device claim without a verified link.
3. Before redirecting to Stripe, bind the touch snapshots, consent version, exact approved preview, PostHog distinct ID, matching inputs, order UUID and quote to the internal checkout. Pass opaque references to Stripe. Do not put photos, raw IP, UA or emails in metadata.
4. For browser-originated context, take IP only from the platform's verified proxy path and UA from that browser request. Never send the webhook sender's IP, server UA, fabricated identifiers or internal traffic. Limit access and retention. On opt-out suppress affected browser and server destinations, including queued retries. Store suppression reason separately from operational records.

### The two clocks

| Field | Correct representation | Fixture |
|---|---|---|
| CAPI event_time | Whole Unix seconds of successful payment, fixed on retry | 1800000123 |
| _fbp → user_data.fbp | Copy the entire eligible browser ID verbatim. Embedded creationTime uses milliseconds | fb.1.1800000000123.987654321 |
| _fbc → user_data.fbc | Copy eligible click cookie verbatim. Embedded creationTime uses milliseconds | fb.1.1800000000123.ExampleClickABC |
| Raw landing fbclid with no matching cookie | Use Meta's parameter builder for the genuine new click and original observation time in milliseconds | 1800000000123 |

Preserve case, suffixes and subdomain index. Same click must keep its original creation time. Never divide the cookie time by 1000. Never replace a missing click with a random value, payment time or retry time. If there is no real fbclid or eligible click cookie, omit fbc. Do not invent fbp. Reject a malformed locally assembled value and log a reason without its contents. Keep cookie creation time separate from order time.

## 2. Accept payment exactly once in the business ledger

- Verify Stripe-Signature against the unchanged raw body and the endpoint-specific secret via stripe-node before acting. Enforce the expected account, environment and API version. Reject invalid signatures. Limit accepted events to checkout.session.completed and checkout.session.async_payment_succeeded. A completed but unpaid session waits for confirmed success. Never emit a paid Purchase for no_payment_required, expired, failed, canceled or zero-paid sessions.
- Filter before **every** destination. Production requires production deployment, expected live account, event.livemode and session.livemode true, verified non-mock checkout, no QA/internal marker and trusted production configuration. Keep Stripe test keys, endpoint secrets, Meta dataset, browser pixel and PostHog project separate. In staging use Meta Test Events on a test dataset. test_event_code alone is not isolation. Block production analytics on missing or conflicting configuration. Real live internal transactions still require finance/tax reconciliation even if excluded from marketing.
- Match session ID, order ownership, currency USD, immutable server quote, line items and paid total. Physical merchandise subtotals before tax in cents are 9900, 11400, 14900 and 16400. Separate the 2900 digital fallback and 8500 linked upgrade. Compare subtotal and total separately when tax is collected. Quarantine mismatches and alert. Never discard an unexplained live charge.
- In one durable DB transaction, insert the inbound receipt unique by (mode, account, stripe_event_id), lock the order, verify the allowed state transition, associate the unique Checkout Session and PaymentIntent where present, and mark the order paid once. Enforce unique business conversion by (store, mode, order_id, event_name). Two different Stripe event IDs can represent the same sale. Flag genuinely different charges against one order for review.
- Create one random UUID once and persist as purchase_event_id before network I/O. Freeze paid_at from confirmed success, amount, SKU snapshot and currency. Insert independent outbox rows for Meta and PostHog plus separate finance, state-ledger and fulfillment work. Commit before acknowledging Stripe. Return 2xx for durable duplicates, 4xx for invalid signatures and 5xx for transient persistence failure. A duplicate after rollback must be reprocessable.
- Wake a durable delivery worker immediately after commit. Target first CAPI attempt within five seconds of confirmed payment receipt. Run a periodic recovery sweep. Never wait for PDF, Topaz, the cancellation hold or Artelo. Never rely on a detached Promise after a serverless response.

## 3. Hybrid Purchase wire contract

Both senders use the same production dataset, exact event name Purchase, stored UUID and the same USD merchandise amount after discounts and before sales tax. Send a two-pack once, with quantity two. Keep the separately paid digital upgrade linked to its parent and outside new-customer counts. Record its incremental $85 once, never a new $114 sale. Use a separate UpgradePaid analytics event for incremental reporting under this plan.

**Server.** Send one event per request to the configured supported Graph API version and dataset /events endpoint. Token stays server-side. Illustrative data below uses reserved test IP and example identifiers. The email hash represents normalized test@example.com. Replace fixtures with genuine permitted data.

```json
{
  "data": [{
    "event_name": "Purchase",
    "event_id": "71e460e3-bb41-4af6-bace-79f49431ff91",
    "event_time": 1800000123,
    "action_source": "website",
    "event_source_url": "https://example.com/checkout",
    "user_data": {
      "em": ["973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b"],
      "fbp": "fb.1.1800000000123.987654321",
      "fbc": "fb.1.1800000000123.ExampleClickABC",
      "client_ip_address": "192.0.2.10",
      "client_user_agent": "ExampleBrowser/1.0"
    },
    "custom_data": {"currency":"USD","value":164,"order_id":"example-order-42"}
  }]
}
```

Use the real sanitized conversion source URL. Strip query strings, tokens and session IDs. Trim and lowercase email, SHA-256 UTF-8 once, lowercase hex. When a supported SDK hashes automatically pass its expected input form. Optionally add consistently hashed eligible external_id. Never hash fbp, fbc, UA or IP. Never send pet images, pet names, private links or sensitive custom fields.

**Browser.** The authorized return page reads a minimal paid-order projection from the server with no shared cache. While pending, poll briefly with bounded backoff. Never infer payment from a URL parameter. After verified paid state and current permission, choose exactly one Pixel owner, GTM or the client integration. For the fixture, the equivalent browser call is:

```js
fbq("track", "Purchase", {value: 164, currency: "USD"}, {eventID: "71e460e3-bb41-4af6-bace-79f49431ff91"})
```

Pass the stored ID through dataLayer when GTM owns the tag. Guard React remounts, reloads and tabs with an atomic short-lived server claim for the eligible return plus a local sent marker. Mark browser invocation separately from network receipt. Do not replay old purchases from order history. If the tab never returns, server delivery must stand alone. Test both arrival orders.

**PostHog.** One server owner of order_completed. Reuse the browser's authorized distinct ID captured at checkout, not a webhook-generated visitor. Use the same stored UUID as the top-level event uuid where supported and stable $insert_id as a property. Include timestamp, order ID, value, currency, pack, frame, digital flag and sanitized campaign dimensions. Use a verified immediate delivery path or a durable worker with explicit HTTP response validation. SDK queue insertion and process shutdown are not delivery receipts. Keep the existing Next.js adapter if compatible. Never rely on a webhook's browser cookie context.

## 4. Retry and diagnostics

Separate row per (purchase_event_id, destination). Fields: state, attempt_count, next_attempt_at, lease_until, accepted_at, last_http_status, redacted_error_code, provider_trace_id. Browser observations do not share the server retry queue.

| Outcome | Action |
|---|---|
| queued → leased | Claim atomically and release stale leases after 60 s. Request timeout 10 s. |
| Meta accepted | Require HTTP success and events_received = 1 for the one-event request. Store trace ID and inspect warnings. |
| PostHog accepted | Require verified successful ingestion response for the configured endpoint. Reconcile downstream by UUID. |
| Timeout, 429, 5xx or transient provider error | Retry only the failed destination after 1, 5, 15, 60, 180 and 360 minutes with bounded jitter. Honor Retry-After. Same ID, event time and amount. |
| Invalid payload, wrong credentials or unrecognized 2xx | Quarantine for inspection. Alert immediately on credentials or configuration errors. Never mark sent. |
| No consent or test traffic | Suppressed with reason. No production retries. |
| Six retries exhausted | Dead letter, alert and permit reviewed replay with original identifiers within provider limits. |

Automated retries are at-least-once. A lost provider response can cause a repeat request. Enforce business uniqueness locally and reconcile daily. Do not rerun fulfillment to repair analytics.

**Target** Purchase EMQ > 8/10 in Events Manager. No guaranteed score. Report unavailable as pending. Check coverage of valid email, IP, UA and fbp among eligible orders. Check fbc among observed Meta clicks only. Never improve the score by inventing user data. Compare consent-eligible Stripe payments to outbox acknowledgments and PostHog distinct orders. Ads Manager attribution is a separate population.

## Release tests

Run in isolated environments. Save sanitized counts and UUIDs. Fail if any of these results differ.

1. Valid payment + open tab → one ledger sale, one CAPI acceptance, one browser attempt with identical ID, one deduplicated Meta conversion in Test Events, one PostHog order.
2. Tab closed, Pixel blocked or delayed async success → one server sale without requiring browser return. Unpaid completion alone → zero.
3. Same webhook three times, two event types for one session, concurrent workers and browser refresh → one business sale. Second genuine charge → review.
4. CAPI 500 while PostHog succeeds, and the reverse → only failed platform retries. Meta 200 with zero accepted → never sent. Topaz offline → conversion still dispatched.
5. Forged callback, test key, live internal QA, opt-out and no fbclid → verify each exclusion independently. Missing fbclid alone does not suppress an otherwise eligible sale.
6. Verify 10-digit payment seconds, 13-digit cookie milliseconds, normalized hash, no raw email in telemetry, no duplicate GTM tag and preserved consent after restore.

[Meta CAPI](https://www.facebook.com/business/tools/conversions-api) · [Stripe webhooks](https://docs.stripe.com/webhooks) · [PostHog Node](https://posthog.com/docs/libraries/node)

## Pinned source audit · 2026-12-22

- [meta/capi-param-builder / cookies.js](https://github.com/meta/capi-param-builder/blob/6ccf5e2226c99e862a36c1bd544dc0a92dc638bf/client_js/shared/model/cookies.js) — cookie parsing and click timestamp changes.
- [meta/capi-param-builder / cookieUtil.js](https://github.com/meta/capi-param-builder/blob/6ccf5e2226c99e862a36c1bd544dc0a92dc638bf/client_js/shared/utils/cookieUtil.js) — real cookie creation with Date.now().
- [meta/capi-param-builder / cookieUtil.test.js](https://github.com/meta/capi-param-builder/blob/6ccf5e2226c99e862a36c1bd544dc0a92dc638bf/client_js/shared/tests/cookieUtil.test.js) — millisecond and suffix fixtures.
- [meta/facebook-nodejs-business-sdk / server-event.js](https://github.com/meta/facebook-nodejs-business-sdk/blob/83321d06ba8c38f7f2a16df5dbaa38cca846c551/src/objects/serverside/server-event.js) — Unix seconds for event_time.
- [meta/facebook-nodejs-business-sdk / user-data.js](https://github.com/meta/facebook-nodejs-business-sdk/blob/83321d06ba8c38f7f2a16df5dbaa38cca846c551/src/objects/serverside/user-data.js) — browser matching data and normalization.
- [stripe/stripe-node / Webhooks.ts](https://github.com/stripe/stripe-node/blob/82fcffbb9d570af555a919c449a485c17cbbf265/src/Webhooks.ts) — raw payload verification.
- [dj-stripe/dj-stripe / core.py](https://github.com/dj-stripe/dj-stripe/blob/dd8708122446ed2bbe49b63bb4b8a3bd1e5b5a9e/djstripe/models/core.py) — transactional event processing and duplicate races.
- [PostHog/posthog-js / createPostHog.ts](https://github.com/PostHog/posthog-js/blob/e4ceaf236eea3195f74f9a463fc5a4663b788949/packages/next/src/server/createPostHog.ts) — Next.js consent handling.
- [PostHog/posthog-js / identity.ts](https://github.com/PostHog/posthog-js/blob/e4ceaf236eea3195f74f9a463fc5a4663b788949/packages/next/src/shared/identity.ts) — identity resolution across requests.
- [PostHog/posthog-js / client.ts](https://github.com/PostHog/posthog-js/blob/e4ceaf236eea3195f74f9a463fc5a4663b788949/packages/node/src/client.ts) — immediate capture and event UUID handling.

---

## PostHog Session Replay Privacy Masking (Locked v2.4)
- Add `className="ph-no-capture"` on **every** customer photo, preview image, and canvas element.
- Configure `session_recording` with `maskAllInputs: true` and `blockSelector: "[data-private], input[type=file], img[src^='blob:'], img[src^='data:'], img[src*='/api/previews/'], canvas"`.
- Redact `session_id`, `token`, and `sig` query params in `before_send` and `maskCapturedNetworkRequestFn` (see `reference/v23/src/lib/posthog-client.ts`).
