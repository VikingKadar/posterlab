# Posterlab

Posterlab is a US shop with one product: an AI-made portrait of a pet or a dad, printed as a framed 12×16 for $89, with shipping inside the United States included. The target launch is Valentine's Day 2027.

This repository is the local foundation. It runs without Stripe, Gemini, Artelo, Upstash, or Turnstile keys. Nothing here signs you up for a paid service, deploys the app, or places a real print order.

## What works with no keys

1. The landing page explains the single product, the four styles, and the preview-before-pay flow. It does not show reviews or other social proof.
2. `/create` lets a customer pick one style and upload a JPG, PNG, or WebP photo (10 MB max). Dog Dad Valentine can take a second photo.
3. The server stores the photo, applies the session and IP limits, and returns immediately. A background task (Next.js `after`) makes the preview.
4. With no `GEMINI_API_KEY`, the image provider is a mock. It returns a labeled placeholder, not a likeness. The preview the customer sees is a watermarked JPEG whose long edge is at most 1000 pixels.
5. `/preview/[id]` polls until the preview is ready, then offers checkout.
6. With no `STRIPE_SECRET_KEY`, checkout is a local form. Submitting it simulates a paid Checkout session. No card is charged.
7. After that simulated payment, the app makes a full-resolution file (no watermark, fitted to 3600×4800, which is 12×16 at 300 dpi) and records a mock Artelo order. Mock orders are marked test orders and are not sent anywhere.
8. `/success` shows the printer reference. `/privacy` explains the 30-day photo deletion.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Use any photo of a pet or a person. The portrait will be a placeholder until a Gemini key is set.

## Scripts

```bash
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
```

## Architecture

```
src/lib/styles.ts            four styles and the fixed prompts
src/lib/product.ts           the $89 framed 12×16, including the Artelo catalog fields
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

Generation is not a separate worker. The preview route responds with `202`, then `after()` keeps running `processPreview` in the same Node process. That is enough for local dev and for a Vercel function with `maxDuration` of 300 seconds. If a preview stays queued, the preview page can retry it.

### Gemini

When `GEMINI_API_KEY` is set, `GeminiImageProvider` calls

`POST {GEMINI_API_BASE}/models/{model}:generateContent`

with the style prompt, the photo as `inline_data`, `responseModalities: ["IMAGE"]`, aspect ratio `3:4`, and `imageSize` `1K` (preview) or `4K` (print). The header is `x-goog-api-key`. Default models are `gemini-nano-banana-2.1` for both steps. Those ids are the Nano Banana 2.1 names from Google's image-generation docs as of 17 December 2026. Override them with `GEMINI_PREVIEW_MODEL` and `GEMINI_PRINT_MODEL` (for example `gemini-3-pro-image` or `gemini-nano-banana-3`).

The preview is always passed through the watermark, including Gemini output. The print file is not.

`GEMINI_DAILY_GENERATION_CAP` (default 40) counts generate calls per UTC day in the rate-limit store. It is a local brake. It is not a spending cap inside Google. Set that cap on the Gemini account as well.

### Stripe

`STRIPE_SECRET_KEY` starting with `sk_test_` creates a hosted Checkout Session for $89 with US shipping collection and `metadata.previewId`. `sk_live_` keys are refused unless `ALLOW_LIVE_STRIPE=true`.

The webhook `POST /api/stripe/webhook` verifies `STRIPE_WEBHOOK_SECRET` and, on `checkout.session.completed`, makes the print file and the Artelo order. Unsigned webhooks are rejected. For local Stripe tests:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

There is no Stripe publishable key in the UI because Checkout is hosted. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is reserved for later.

### Artelo

The client follows the public create-order docs: `POST https://www.artelo.com/api/open/orders/create` with `Authorization: Bearer`. The body is one `IndividualArtPrint`, size `x12x16`, orientation `Vertical`, `frameColor` `NaturalOak`, `paperType` `MattePoster`, framing service on, unit price and total 89 USD. The artwork is `designs[0].sourceImage.url`.

Without `ARTELO_API_KEY` the client returns a fake order in status `Ignored` and does not call the network. With a key, `isTestOrder` stays `true` unless `ARTELO_ALLOW_LIVE_ORDERS=true`. Artelo's own docs say test orders are not billed or shipped. A localhost artwork URL is refused when the real client is on, because Artelo downloads the file itself. Set `PRINT_IMAGE_PUBLIC_BASE_URL` to a public https origin before a real call.

### Abuse protection

- 3 previews per browser session (cookie `posterlab_sid`, 30 days) and 10 per IP per day. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` switch the store to Upstash's REST API (`INCR`, then `EXPIRE` on the first hit). Otherwise the limits are in memory and reset when the process restarts.
- Turnstile renders only when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set, and is verified only when `TURNSTILE_SECRET_KEY` is set. With no secret, the check is skipped.
- Uploads are checked by magic bytes, not the browser's content type, and rejected over 10 MB.
- A content screen (person or pet present, block disallowed images) is an explicit no-op. Turning it on would call a vision model.

### Photo deletion

Each job stores `deleteAfter`, 30 days from creation (`PHOTO_RETENTION_DAYS`). Starting a preview deletes expired uploads, previews, print files, and job records. Jobs that are mid-generation are left alone. There is no daily cron yet, so files can sit longer than 30 days if nobody starts a preview. The retention note is on the upload form, the landing page, and `/privacy`. That page is a product note, not a finished privacy policy.

## What still needs real keys

| Need | Variable | Until then |
| --- | --- | --- |
| Real portraits | `GEMINI_API_KEY` | Placeholder image |
| Hosted card checkout | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Simulated checkout |
| A printer order Artelo can see | `ARTELO_API_KEY` plus a public image URL | Local mock order |
| Shared rate limits | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Memory, per process |
| Bot check | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Check skipped |

Do not set the Gemini, live Stripe, or live Artelo flags in this environment unless you intend to spend money. Test orders (`isTestOrder: true`) are the only Artelo mode this code will use on its own.

The site sends `noindex` until `NEXT_PUBLIC_ALLOW_INDEXING=true`. A test-mode banner stays on until `NEXT_PUBLIC_HIDE_TEST_BANNER=true`. A live Stripe or Artelo flag keeps a warning banner anyway.

## Not built yet

Finished terms, privacy policy, and refund copy. Order email. Meta Pixel, Conversions API, and PostHog. A human approval step that actually holds a live Artelo order out of production (the public create endpoint sends a ready order to production; test orders land in `Ignored`). Public file hosting for the print URL. US sales tax. A vision check on uploads. A scheduled deleter. Prompt tests against real photos.

## Open questions

- Which Nano Banana model keeps a face most recognizable for preview (1K) and for print (4K). The code defaults both to `gemini-nano-banana-2.1`. `gemini-3-pro-image` and `gemini-nano-banana-3` are drop-in env overrides. Gemini 2.5 Flash Image should not be used; Google is retiring it.
- Whether Artelo's oak framed poster is exactly `frameColor: NaturalOak` and `paperType: MattePoster`. That mapping comes from the pricing note "inramad poster ekram" plus the public catalog enums. `frameStyle` is omitted because the place-an-order example keys the frame off `frameColor`. Confirm on a test order before anything is billed.
- 4K output is a bit under 3600×4800. The print file is fitted up to that size. It does not invent detail. `dangerouslySkipDPICheck` is left off.
- How a live order should wait for a person to approve the portrait. No hold flag showed up on the public create endpoint. Test mode avoids the question.
- Where the print file will be hosted so Artelo can download it (private blob storage with a short-lived public URL is the likely shape).
- US sales tax is not collected. Stripe Tax is not enabled.
- Dog Dad Valentine is the hardest likeness problem because it needs two subjects. The form accepts one photo or two. Whether two photos is enough has to be judged on real model output.
- The Swedish Stripe account's fee on US cards was not confirmed. The $89 price assumes the margin sheet's 2.9% + $0.30.
- Company entity, domain, and the decision to turn on live keys are outside this foundation.
