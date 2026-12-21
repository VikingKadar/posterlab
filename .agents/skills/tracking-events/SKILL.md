---
name: tracking-events
description: Posterlab's 8 canonical tracking events for PostHog, Meta Pixel, and Meta CAPI with event_id deduplication plus Berghs UTM sessionStorage rules. Load before touching analytics, pixels, or webhooks.
---

# Posterlab Tracking & UTM Spec

## Berghs UTM & Attribution Rules
- Required parameters on all paid/campaign links: `utm_source`, `utm_medium`, `utm_campaign` — **strictly lowercase**.
- `utm_medium` must match GA4 default channel grouping (e.g., `paid_social`, `email`).
- **Never** put UTM parameters on internal site links.
- On `landing_view`, capture `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, and `fbclid` into `sessionStorage` so attribution survives redirects and Stripe Checkout return URLs. Pass attribution metadata into the Stripe Checkout Session.

## 8 Canonical Events (PostHog + Meta Pixel + CAPI)
Generate a unique UUID `event_id` per user action and pass the **exact same `event_id`** to both browser Meta Pixel and server-side Meta CAPI for deduplication.

| # | PostHog Event | Meta Event | Trigger & Required Properties |
|---|---|---|---|
| 1 | `landing_view` | `PageView` | First page load; persist UTMs + `fbclid` in `sessionStorage` |
| 2 | `style_selected` | `ViewContent` | Style card chosen (`style`: `gallery` | `scandinavian` | `royal`, `preselected`: bool) |
| 3 | `photo_upload_started` | — | User opens file picker / drops file |
| 4 | `photo_uploaded` | — | Valid image uploaded (`mime_type`, `converted_heic`: bool, `size_kb`) |
| 5 | `preview_generated` | `PreviewGenerated` (custom) | Nano Banana 3 preview rendered (`style`, `preview_num`: 1|2, `load_time_ms`) |
| 6 | `variant_changed` | — | Frame or pack changed (`frame`: `black` | `oak`, `pack`: `single` | `two_pack`, `digital_bump`: bool) |
| 7 | `checkout_started` | `InitiateCheckout` | Stripe Checkout session created (`value`, `currency: "USD"`, `items`, `event_id`) |
| 8 | `order_completed` | `Purchase` | **Server-side Stripe webhook ONLY** (`value`, `currency: "USD"`, `order_id`, `event_id`, hashed email/external_id for CAPI) |

## Verification Rules
- Never fire `Purchase` only on the thank-you page (ad blockers & tab closes drop events).
- Verify `event_id` deduplication in Meta Events Manager Test Events before spending a single krona on ads.
