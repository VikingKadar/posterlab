# Posterlab

Valentine's Day 2027 pet-portrait shop for a Swedish AB selling **100% to the USA**. Built with Next.js (Vercel), Stripe Checkout in USD, Gemini Nano Banana 3 previews, Topaz post-purchase upscaling and Artelo print-on-demand.

The locked truth is [`AGENTS.md`](AGENTS.md) + [`.agents/skills/`](.agents/skills/). Approved US-English copy lives in [`src/content/site-copy.en-US.json`](src/content/site-copy.en-US.json) (source: [`docs/copy/`](docs/copy/)).

## Locked offer (21 Dec 2026)

| Offer | Price |
|---|---:|
| 12×16" framed portrait, Black or Natural Oak frame, free US shipping | **$99** |
| Framed + high-resolution digital file (+$15 bump) | **$114** |
| 2-pack framed, same US address | **$149** |
| Digital-only — **not shown in the main flow**; exit-intent/recovery/after 3 Feb only | $29 |

- Exactly 3 styles: `gallery` (The Gallery), `scandinavian` (The Scandinavian), `royal` (The Royal).
- Default frame **Black**; second frame **Natural Oak**. Single size 12×16".
- No account before purchase. $99 is visible before upload. Max **2 free previews** per visitor/24h.
- Free printable **Gift Reveal PDF** immediately after purchase.
- Zero fake reviews/AI-UGC. Always **"Printed & framed in the USA"**. Never "hand-painted by artists".
- Photos: unpurchased deleted at 48h by default (clamped 24–72h); purchased deleted **30 days after delivery** is recorded.

## What is implemented (Task 1–5)

### Task 1 — design system & 4-step mobile funnel
- Warm gallery design in [`src/app/globals.css`](src/app/globals.css): `#FAF9F6`, `#1C1C1C`, stone `#E8E4DC`/`#F2EFE9`, burgundy `#6B1D2A`, gold `#B08D57`.
- Instrument Serif headings + Inter UI via `next/font`; buttons are ≥52px on mobile.
- Landing page: approved hero copy, framed sample portrait, `$99 · Free US Shipping`, one primary CTA, deadline note.
- `/create`: 3 style cards, `?style=gallery|scandinavian|royal` pre-selects + smooth-scrolls to upload + emits `style_selected(preselected:true)`.
- Upload: `$99 · Free US Shipping · Printed & Framed in the USA` above zone, best/avoid photo guide, native file input (JPG/PNG/WebP/HEIC), client + server validation, **server-side HEIC→JPEG** with `heic-convert`.
- Preview page: progressive trust loading screen (approved status lines + quality facts + frame/detail photos), then watermarked ≤800px preview inside a live **Black / Natural Oak** frame switcher.
- Order builder: base $99, +$15 digital file, or $149 2-pack; Apple Pay / Google Pay / Link-enabled Stripe Checkout when Stripe is configured. Mock Checkout when not.

### Task 2 — AI preview + cost protection
- Gemini **Nano Banana 3** at 1K, 3:4 (`GEMINI_PREVIEW_MODEL=gemini-nano-banana-3`).
- Two artifacts are stored privately: the unwatermarked `originals/{id}` and the displayed watermarked `previews/{id}.jpg` (≤800px).
- Cloudflare Turnstile widget + server `siteverify` before every generation (skipped only when unset for local dev).
- HttpOnly `posterlab_sid` cookie + IP daily bucket: **max 2 previews per session/24h**, 10 per IP/day default. Config can tighten the session limit but never raise it above 2.
- Atomic **$25/day USD circuit breaker** in Upstash Redis (or in-memory for local dev): `INCRBYFLOAT ai:usd:YYYY-MM-DD` with rollback if the reservation crosses the cap. Cost estimate is `GEMINI_PREVIEW_COST_USD` (default $0.04 per 1K preview). At the cap the UI shows **"High demand right now, leave your email"** + `/api/waitlist`.

### Task 3 — Stripe Checkout, verified webhook, Topaz, Artelo, Gift Reveal
- Server-side prices only: `parseOrderSelection` + `quoteOrder` in [`src/lib/product.ts`](src/lib/product.ts). The digital bump and 2-pack are mutually exclusive; no $164 tier is invented.
- Stripe Checkout (`payment` mode, USD, US shipping only) with metadata: `preview_id`, `style`, `frame`, `pack`, `digital_bump`, `event_id`, `order_total_cents` + all `utm_*`/`fbclid`.
- Webhook `/api/stripe/webhook` verifies signature with the raw body, accepts `checkout.session.completed` + `checkout.session.async_payment_succeeded`, checks session↔preview match, selection and amount, and is idempotent.
- Post-purchase flow is on the **exact stored original preview** — never a new generation:
  1. Gift Reveal PDF → `gifts/{id}.pdf`, link on `/success`.
  2. `upscaleApprovedPreview` → **Topaz Image API** `/enhance/async`, model `Upscale High Fidelity V3`, output 3675×4875, poll `/status`, download `/download`, normalize to exactly **3675×4875 px @ 300 DPI** JPEG. Without `TOPAZ_API_KEY` a local sharp fallback produces the same dimensions from the same preview and marks `upscaleProvider: "local"`.
  3. Artelo `orders/create`: one `IndividualArtPrint`, `x12x16`, `MattePoster`, Black→`BlackOak`, Natural Oak→`NaturalOak`, framing on, no mat. 2-pack is one line with `quantity: 2`, `unitPrice: 74.50`, `total: 149`. `isTestOrder: true` unless both a key and `ARTELO_ALLOW_LIVE_ORDERS=true` exist.
- Print file URL is a **signed, short-lived HMAC URL** `/api/print/[id]?expires=…&signature=…` (default 15 min). No public print access. Digital-bump buyers get `/api/orders/digital?session_id=…` on `/success`.
- Gift Reveal is a 2-page US Letter PDF built with `pdf-lib` from Claude's approved copy: cover + inside spread, optional preview in the chosen frame. Set `GIFT_REVEAL_DELIVERY_WINDOW_DATES` only when real fulfillment dates exist; otherwise the "Arriving" line is omitted.

### Task 4 — 8-event tracking
Canonical contract in [`src/lib/tracking-events.ts`](src/lib/tracking-events.ts), server dispatch in [`src/lib/tracking.ts`](src/lib/tracking.ts), browser half in [`src/lib/tracking-client.ts`](src/lib/tracking-client.ts).

| # | PostHog | Meta | Emitted from |
|---:|---|---|---|
| 1 | `landing_view` | `PageView` | `/api/tracking` relay once per browser tab; captures UTM/fbclid in `sessionStorage` |
| 2 | `style_selected` | `ViewContent` | style card / `?style=` preselect |
| 3 | `photo_upload_started` | — | file picker or drop |
| 4 | `photo_uploaded` | — | after valid upload (`mime_type`, `converted_heic`, `size_kb`) |
| 5 | `preview_generated` | `PreviewGenerated` custom | when preview reaches ready (`style`, `preview_num`, `load_time_ms`) |
| 6 | `variant_changed` | — | frame / pack / digital bump change |
| 7 | `checkout_started` | `InitiateCheckout` | server after **new Stripe test/live session** created; browser pixel uses the returned `eventId` |
| 8 | `order_completed` | `Purchase` | **server-side Stripe fulfillment only**; hashed email + external_id |

- Browser events: Meta Pixel receives the event + `eventID`; the relay sends PostHog and Meta CAPI with the **same UUID `event_id`**. PostHog also receives `$insert_id` for idempotency.
- CAPI sends SHA-256 hashed `em` and `external_id`, IP, user agent, `_fbp`/`_fbc` (or built from `fbclid`), plus optional `META_CAPI_TEST_EVENT_CODE`.
- Not configured = skipped cleanly, no network call. No fake analytics keys are included.
- `checkout_started`/`order_completed` are deliberately **not** emitted by the mock checkout (no Stripe session). Configure a Stripe **test** key to verify them in PostHog/Meta Test Events.

### Task 5 — privacy, retention, QA
- `purgeExpiredCustomerFiles`: unpaid deadline from `UNPURCHASED_RETENTION_HOURS`; paid jobs are kept until `deliveredAt` then 30 days.
- `/api/cron/cleanup` (Authorization: Bearer `CRON_SECRET`) runs daily at 04:00 UTC via [`vercel.json`](vercel.json). It first polls live Artelo orders (`get-by-id`) and records `deliveredAt` when status is `Delivered`; it then purges what is due.
- `/privacy` explains retention and processors. Still a product note, not legal advice.
- Tests: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` all pass. 42 tests cover locked prices/styles, HEIC, ≤800px watermark, 3675×4875@300 fallback, Topaz request/poll/download with mocked fetch, signed URLs, pricing, fake tracking payload/dedup, retention, delivery sync, full preview→paid flow and Gift Reveal PDF.
- Mobile QA screenshots in [`docs/qa/`](docs/qa/): landing 390×844, upload, loading, Black/Oak preview, order builder, mock checkout, success, Gift Reveal PDF.

## Run locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
# http://localhost:3000
```

With no keys you get the complete mock flow: mock preview image (clearly labelled), simulated checkout, local sharp upscale, mock `Ignored` Artelo order. No card is charged and no real print is produced.

Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`, `npm test`.

## Production checklist before launch

1. **Storage:** this implementation persists private files under `DATA_DIR` (`.data/`) locally. Vercel functions have an ephemeral filesystem — move jobs/uploads/originals/previews/prints/gifts to durable private object storage (Vercel Blob / R2 / S3 with signed URLs) and bind `DATA_DIR`-style helpers to it. This is the largest remaining backend task before a real Vercel deploy.
2. **Keys / accounts:** enter test keys first (`STRIPE_SECRET_KEY=sk_test_…`, Stripe webhook secret, `GEMINI_API_KEY`, `TOPAZ_API_KEY`, `ARTELO_API_KEY` test mode). Live charging/ordering stays blocked without explicit flags. Live ads/emails/PR merge need Viking's explicit OK.
3. **Stripe:** verify Apple Pay/Google Pay domains in Stripe; Link is dynamic. Register `/api/stripe/webhook` for checkout.session.completed + async_payment_succeeded. Confirm amount/selection in a Stripe test purchase.
4. **Artelo:** confirm `BlackOak`/`NaturalOak` + `MattePoster`/framing payload against a test order and verify the print asset fetches through the signed URL. Set `PRINT_IMAGE_PUBLIC_BASE_URL` to the public https origin and a strong `PRINT_URL_SIGNING_SECRET`.
5. **Topaz:** real API path is covered by mocked-fetch tests only. Run one real test order's upscale before launch; set `TOPAZ_POLL_TIMEOUT_MS` within the webhook maxDuration (300s) and consider making fulfilment asynchronous if Topaz queues grow.
6. **Tracking:** plug real PostHog project key + Meta Pixel ID/CAPI token in test mode. Verify all 8 events in PostHog and Meta Events Manager Test Events; dedup is by `event_id`. Checkout/purchase need Stripe test webhook traffic, not the mock checkout.
7. **Turnstile / Upstash / Cron:** set site+secret keys, Upstash REST URL/token (required for shared limits and the $25 breaker), `CRON_SECRET`, and confirm the daily cron runs. In-memory buckets are local only.
8. **Copy:** site copy is Claude's final copy. Gift-reveal/order-confirmation emails are drafted in `docs/copy/` but **no customer email is sent by this code** — approval gate. Add an email provider only with Viking's OK. FAQ JSON-LD has unresolved legal placeholders (`SUPPORT_EMAIL`, `DAMAGE_CLAIM_DAYS`, delivery window) and is not wired into a page yet.
9. **Assets:** hero is a crop from Posterlab's own press-kit image (`Epic dog.jpeg`); frame-detail photos are existing Prodigi reference assets on Viking's machine. They are labelled as sample/frame reference, not as Artelo customer orders. Replace with real Artelo sample photos before launch. No fake reviews or AI-UGC are used.
10. **$29 hidden offer:** constant is reserved in `PRODUCT.hiddenDigitalOnlyPriceCents` (2900) and approved exit-intent copy is in the copy JSON, but no exit-intent/recovery flow or after-cutoff digital pivot is wired. Do not surface it in the main flow.
11. **Legal:** finish terms/privacy/refund policy and tax review; this note is not legal advice.
12. **Pricing verification:** $99/$114/$149 and fee/margin baselines come from AGENTS.md/skills; do not change them without Viking.

## Architecture map

- `src/app/api/previews/*` — preview start/poll/retry, watermarked image.
- `src/app/api/checkout`, `checkout/simulate` — mock or Stripe Checkout; server-side prices.
- `src/app/api/stripe/webhook` — verified Stripe event.
- `src/lib/previews.ts`, `providers/gemini.ts`, `rate-limit.ts`, `topaz.ts`, `fulfillment.ts`, `artelo.ts`, `gift-reveal.ts`, `signed-url.ts`.
- `src/lib/tracking*.ts` — canonical event map, PostHog/CAPI dispatch, Meta Pixel client helpers.
- `src/app/api/tracking`, `waitlist`, `orders/gift-reveal`, `orders/digital`, `print/[id]`, `cron/cleanup`.
- `docs/ai-briefs/` + `docs/copy/` + `docs/qa/` — roles, approved copy, QA evidence.

_Last built: 21 Dec 2026. All live-money paths remain feature-flagged off by default._
