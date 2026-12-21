---
name: meta-capi-posthog-tracking
description: Hybrid Meta Conversions API + Browser Pixel deduplication, exact SHA-256 user_data normalization, per-platform retry status, and PostHog session replay privacy masking for Posterlab v2.3. Grounded in facebook/facebook-nodejs-business-sdk (83321d0) and PostHog/posthog-js (e4ceaf2).
---

# Meta CAPI & PostHog Privacy-Safe Tracking (v2.3)

## Verified Source Repos
- **`facebook/facebook-nodejs-business-sdk`** (`83321d0`, `src/objects/serverside/server-event.js`, `user-data.js`, `utils.js`): Exact CAPI payload schema, `event_id` dedup, `action_source: "website"`, unhashed `fbp`/`fbc`/`client_ip_address`/`client_user_agent`, and normalized SHA-256 PII fields.
- **`PostHog/posthog-js`** (`e4ceaf2`, `packages/browser/`): Next.js App Router client initialization, `maskAllInputs: true`, `ph-no-capture` class + `blockSelector` safety net, and URL token redaction in `before_send`.
- **Posterlab reference modules:** `reference/v23/src/server/meta-capi.ts`, `reference/v23/src/lib/posthog-client.ts`.

## Non-Negotiable Rules
1. **Hybrid Meta Purchase with Deterministic `event_id`:**
   - Fire `Purchase` from **both** Server CAPI (immediately on Stripe `checkout.session.completed`, before Topaz/Artelo) AND Browser Pixel on `/checkout/success` using the exact same `event_id = "purchase_" + checkoutSessionId`.
   - `event_time` = Unix timestamp in **seconds** of payment (never send time, never milliseconds).
   - `event_source_url` = canonical URL **stripped of query string** (never leak `session_id` or signed tokens).
2. **Exact `user_data` Rules (Verified Against Meta SDK):**
   - **Unhashed:** `client_ip_address` (customer's IP captured at checkout, NEVER Stripe's webhook IP), `client_user_agent` (customer's UA), `fbp`, `fbc`.
   - **`fbc` format:** `fb.1.<creation_time_ms>.<fbclid>` — `fbclid` is case-sensitive and must NEVER be truncated.
   - **Normalized then SHA-256 (lowercase hex, array-wrapped):** `em` (trim + lowercase), `ph` (digits only, prepend `1` for 10-digit US numbers), `fn`, `ln`, `ct`, `st`, `country` (NFC lowercase letters only), `zp` (first 5 digits), `external_id` (hashed `visitorId`).
3. **Separate Per-Platform Retry State (Fixes PR #3 Bug):**
   - Never mark a tracking event as "sent" when the HTTP call fails or returns non-2xx.
   - Track delivery status independently per platform (`meta_capi_status`, `posthog_status`) so a failed Meta call is retried without duplicating PostHog events.
4. **PostHog Session Replay Privacy Masking:**
   - Add `className="ph-no-capture"` on **every** customer photo, preview image, and canvas element.
   - Configure `session_recording` with `maskAllInputs: true` and `blockSelector: "[data-private], input[type=file], img[src^='blob:'], img[src^='data:'], img[src*='/api/previews/'], canvas"`.
   - Strip query params (`session_id`, `token`, `sig`) in `before_send` and `maskCapturedNetworkRequestFn`.
5. **Split Preview Funnel Events:**
   - Track `preview_requested` (generation started), `preview_generated` (server-side ready), `preview_viewed` (client actually rendered), and `preview_failed` (timeout/error) separately.
