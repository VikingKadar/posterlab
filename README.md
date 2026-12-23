# Posterlab

Posterlab turns a photo of one dog or cat into a framed 12×16-inch portrait. US shipping is included. One framed portrait costs $99 and two matching copies cost $149. One optional digital file costs $15 per order.

This repository is the local foundation. It runs without Stripe, Gemini, Artelo, Upstash, or Turnstile keys. Nothing here signs you up for a paid service, deploys the app, or places a real print order.

## What works with no keys

1. The landing page explains the single product, the three styles, and the preview-before-pay flow. It does not show reviews or other social proof.
2. `/create` accepts a single JPG, PNG, WebP or HEIC/HEIF photo up to 4 MB after resizing. Large files require browser decoding.
3. The server stores the photo, applies the session and IP limits, and returns immediately. A background task (Next.js `after`) makes the preview.
4. With no `GEMINI_API_KEY`, the image provider is a mock. It returns a labeled placeholder, not a likeness. The preview the customer sees is a watermarked JPEG whose long edge is at most 800 pixels.
5. `/preview/[id]` polls until the preview is ready, then offers checkout.
6. With no `STRIPE_SECRET_KEY`, checkout is a local form. Submitting it simulates a paid Checkout session. No card is charged.
7. After that simulated payment, the app makes a full-resolution file (no watermark, fitted to 3675×4875 at 300 dpi including bleed) and records a mock Artelo order. Mock orders are marked test orders and are not sent anywhere.
8. `/success` shows the printer reference. `/privacy` explains the photo retention policy.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Use an authorized photo of one dog or cat. The portrait will be a placeholder until a Gemini key is set.

## Scripts

```bash
npm run dev
npm run lint
npm run typecheck
npm test
npm run growth:build
npm run build
```

## Architecture

```
src/lib/styles.ts            three styles and the fixed prompts
src/lib/product.ts           shared package pricing and Artelo catalog fields
src/lib/catalog.ts           four public product routes and SKUs
src/lib/previews.ts          upload, queue, background preview
src/lib/providers/           ImageProvider: mock (default) or Gemini
src/lib/images.ts            watermark + downscale, and the print-file fit
src/lib/stripe-checkout.ts   Stripe Checkout, or a local stand-in
src/lib/fulfillment.ts       after payment: full-res file, then Artelo
src/lib/artelo.ts            POST /orders/create client, mocked without a key
src/lib/rate-limit.ts        session + IP limits, Upstash REST or memory
src/lib/turnstile.ts         Cloudflare Turnstile, skipped without keys
src/app/api/stripe/webhook   checkout.session.completed → fulfillment
```

Preview state and files live under `DATA_DIR` (default `.data/`, gitignored):

- `uploads/` customer photos
- `previews/` watermarked JPEGs
- `prints/` full-resolution files, written only after payment
- `jobs/` JSON records

Job ids are 32 random hex characters. The print image route returns 403 until the job is paid.

Generation is not a separate worker. The preview route responds with `202`, then `after()` keeps running `processPreview` in the same Node process. That is enough for local dev and for a Vercel function with `maxDuration` of 300 seconds. The page polls while a job is pending and offers a retry after a confirmed failure.

### Gemini

The preview pipeline requests a 2K portrait, saves the result privately and serves a watermarked derivative. Paid fulfillment upscales the approved result. Check `src/lib/previews.ts`, `src/lib/providers/` and `.env.example` for current settings.

### Stripe

`STRIPE_SECRET_KEY` starting with `sk_test_` creates a hosted Checkout Session for the server-quoted package with US shipping collection. `sk_live_` keys are refused unless `ALLOW_LIVE_STRIPE=true`.

The webhook `POST /api/stripe/webhook` verifies `STRIPE_WEBHOOK_SECRET` and, on `checkout.session.completed`, makes the print file and the Artelo order. Unsigned webhooks are rejected. For local Stripe tests:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

There is no Stripe publishable key in the UI because Checkout is hosted. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is reserved for later.

### Artelo

The 12×16 print uses Black or Natural Oak. Each two-pack uses one approved design, a single frame finish and one US delivery address. See `src/lib/artelo.ts` for the order mapping.

Without `ARTELO_API_KEY` the client returns a fake order in status `Ignored` and does not call the network. With a key, `isTestOrder` stays `true` unless `ARTELO_ALLOW_LIVE_ORDERS=true`. Artelo's own docs say test orders are not billed or shipped. A localhost artwork URL is refused when the real client is on, because Artelo downloads the file itself. Set `PRINT_IMAGE_PUBLIC_BASE_URL` to a public https origin before a real call.

### Abuse protection

- 2 previews per browser session (cookie `posterlab_sid`, 30 days) and 10 per IP per day. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` switch the store to Upstash's REST API (`INCR`, then `EXPIRE` on the first hit). Otherwise the limits are in memory and reset when the process restarts.
- Turnstile renders only when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set, and is verified only when `TURNSTILE_SECRET_KEY` is set. With no secret, the check is skipped.
- Uploads are checked by magic bytes, not the browser's content type, and rejected over 4 MB.
- A content screen (person or pet present, block disallowed images) is an explicit no-op. Turning it on would call a vision model.

### Photo deletion

Unpurchased jobs use the configured retention window of 24–72 hours. Purchased photo retention starts at recorded delivery. The recovery link is capped at the file deadline when known. Verify the purge schedule and private object deletion on the deployed infrastructure.

## What still needs real keys

| Need | Variable | Until then |
| --- | --- | --- |
| Real portraits | `GEMINI_API_KEY` | Placeholder image |
| Hosted card checkout | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Simulated checkout |
| A printer order Artelo can see | `ARTELO_API_KEY` plus a public image URL | Local mock order |
| Shared rate limits | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Memory, per process |
| Bot check | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Check skipped |

Do not set the Gemini, live Stripe, or live Artelo flags in this environment unless you intend to spend money. Test orders (`isTestOrder: true`) are the only Artelo mode this code will use on its own.

The site sends `noindex` until `NEXT_PUBLIC_ALLOW_INDEXING=true`. Staging keeps a warning banner. The [growth pack](docs/growth-pack.md) covers the four product pages, the storefront status switch, and how to generate both channel drafts with `npm run growth:build`.

## Not built yet

Finished terms, privacy policy, and refund copy. Order email. Meta Pixel, Conversions API, and PostHog. A human approval step that actually holds a live Artelo order out of production (the public create endpoint sends a ready order to production; test orders land in `Ignored`). Public file hosting for the print URL. US sales tax. A vision check on uploads. A scheduled deleter. Prompt tests against real photos.

## Open questions

- Validate portrait quality with authorized test photos across all three styles.
- Whether Artelo's oak framed poster is exactly `frameColor: NaturalOak` and `paperType: MattePoster`. That mapping comes from the pricing note "inramad poster ekram" plus the public catalog enums. `frameStyle` is omitted because the place-an-order example keys the frame off `frameColor`. Confirm on a test order before anything is billed.
- Verify the 3675×4875 print master and bleed on physical samples.
- How a live order should wait for a person to approve the portrait. No hold flag showed up on the public create endpoint. Test mode avoids the question.
- Where the print file will be hosted so Artelo can download it (private blob storage with a short-lived public URL is the likely shape).
- US sales tax is not collected. Stripe Tax is not enabled.
- Verify processing fees against the four current package totals.
- Company entity, domain, and the decision to turn on live keys are outside this foundation.
