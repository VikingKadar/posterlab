# Posterlab — Second-Opinion PR Checklist

v2.2 · 2026-12-21 · Reviewer: Claude · Builder: DeepSeek Harness
Every PR that touches checkout, generation, storage or tracking gets checked against all four sections. A box is ticked only when the **How to verify** step has actually been run.

---

## 0 · Decide before the first merge

| Conflict | Option A | Option B | Recommendation |
|---|---|---|---|
| Print file size | 3600×4800 px (masterplan) | 3675×4875 px (brief, = 12.25×16.25" incl. 1/8" bleed) | Use whatever Artelo's 12×16" framed template asks for. One constant, one place in code |
| Purchase event source | Client + server, same `event_id` (masterplan) | Server only (brief) | Server is the source of truth. Add the client Purchase only if it reuses the exact same `event_id` and fires once |
| Delete unordered photos | 24h | 72h | 72h. The 24h recovery email links to the preview |

---

## 1 · Stripe webhook & idempotency

**Must**
- [ ] Route handler reads the **raw body** (`await req.text()`) and calls `stripe.webhooks.constructEvent(raw, sig, STRIPE_WEBHOOK_SECRET)` before anything else. Bad signature → 400.
- [ ] Runs on the Node.js runtime, or uses `constructEventAsync` on Edge.
- [ ] Handles `checkout.session.completed` only when `payment_status === 'paid'`. Handles `checkout.session.async_payment_succeeded` if async methods are enabled. `charge.refunded` cancels unshipped work.
- [ ] `event.id` is stored in a table with a **unique constraint**. A duplicate returns 200 and does nothing.
- [ ] One order per `checkout_session.id` (unique). State machine with atomic transitions: `paid → upscaling → ready → submitted → shipped`, e.g. `UPDATE … WHERE status = 'paid' RETURNING`.
- [ ] Artelo order and Topaz job are each keyed on our order id. Code checks for an existing job or order before creating one.
- [ ] The webhook returns 200 fast. Upscaling and the Artelo submission run in a queue or background job, never inside the request.
- [ ] The amount is checked server-side against our own Price IDs. Nothing price-related comes from the client.
- [ ] Metadata carries `preview_id` (1 or 2 for the 2-pack), `style_id`, `frame_color`, `pack_type`, `digital_bump`, `event_id`, `fbp`, `fbc`, `client_ip`, `user_agent`, `utm_*` and the PostHog `distinct_id`.
- [ ] `/checkout/success` only **reads** order status. It never creates or fulfills an order.
- [ ] No secret key in client code (no `NEXT_PUBLIC_` on secrets).

**How to verify**
1. `stripe listen --forward-to localhost:3000/api/stripe/webhook`
2. `stripe trigger checkout.session.completed`, then resend the **same event** twice → exactly 1 order, 1 Topaz job, 1 Artelo order.
3. Send a request with a bad signature → 400, no row written.
4. Kill the worker mid-job and restart → the job resumes without duplicating anything.

**Red flags:** `req.json()` before verification · fulfillment from the success page · price from query params · `try { … } catch {}` that swallows errors and returns 200.

---

## 2 · Topaz quality (print file = approved preview)

**Must**
- [ ] Input is the stored, **unwatermarked original** of the approved preview (`preview_id` from Stripe metadata). Never a new generation, never the watermarked client image.
- [ ] A SHA-256 hash of the source is recorded at approval and checked before upscaling.
- [ ] The watermark is only added when the preview is rendered. The stored original is clean.
- [ ] Output matches the decided print size exactly (see section 0), aspect ratio 3:4, no stretching.
- [ ] 300 DPI metadata, embedded sRGB profile, format and file size per Artelo's spec.
- [ ] Automatic QA before submission: correct dimensions, not blank, similarity to the downscaled source above a threshold. Failures retry with backoff, then alert. Nothing goes to Artelo before QA passes.
- [ ] AI cost is logged per order (target ≤ $3 per paid order).

**How to verify**
1. Place a test order. Download the print file: check pixel size, DPI and ICC profile with `exiftool`.
2. Compare it to the preview side by side at the same size: same image, no watermark, no new details.
3. Force a Topaz failure → order stays in `upscaling`, retries, raises an alert, never submits.
4. Manually check the first 20 real orders.

**Red flags:** calling the image model again after payment · reading the image from a client URL · resizing with CSS-style "cover" crops.

---

## 3 · Tracking & `event_id` deduplication

**Must**
- [ ] Every Pixel event that also goes through CAPI (`InitiateCheckout`, `PreviewGenerated`, `Purchase`) uses the **same `event_id`** in `fbq(…, {eventID})` and in CAPI `event_id`.
- [ ] `Purchase` `event_id` is created at checkout and stored in Stripe metadata, so the webhook can reuse it.
- [ ] The CAPI payload has `event_name`, `event_time` (unix seconds), `event_id`, `action_source: "website"`, `event_source_url`, and `user_data` with SHA-256-hashed, normalized `em`/`ph` plus `client_ip_address`, `client_user_agent`, `fbp`, `fbc`. These come from metadata, because the webhook has no browser context.
- [ ] The same `value` (`amount_total / 100`) and `currency: "USD"` are sent to Pixel, CAPI, GA4 and PostHog.
- [ ] GA4 `purchase` has `transaction_id` = our order id.
- [ ] No plain email or name in `dataLayer` or GA4.
- [ ] A client-side Purchase (if kept) fires once per order, with a sessionStorage flag plus a server check against refreshes.
- [ ] The opt-out ("Your Privacy Choices") stops the Pixel **and** CAPI for that visitor, or sends CAPI with Meta's Limited Data Use flag. Decide which.

**How to verify**
1. Run GTM Preview through the whole flow: each of the 8 `dataLayer` events fires exactly once.
2. In Meta Events Manager → Test Events, `InitiateCheckout` and `Purchase` show **Browser + Server** with status **Deduplicated**. Check Event Match Quality.
3. Place an order with an ad blocker on → `Purchase` still arrives via CAPI and in PostHog server events.
4. Refresh the success page 3 times → still one Purchase.

**Red flags:** `crypto.randomUUID()` called separately in the client and on the server for the same event · Purchase fired on page load without a guard · value in cents in one tool and dollars in another.

---

## 4 · Rate limits, spend cap & auto-deletion

**Must**
- [ ] Cloudflare Turnstile token is verified server-side (`siteverify`) before **every** generation. Check `success`, `hostname` and `action`. Fails closed.
- [ ] The 2-preview limit is keyed on a signed visitor cookie + hashed IP (+ fingerprint if used), with an atomic increment in Upstash **before** generation. If the copy promises "your free preview wasn't used", a failed generation must roll it back.
- [ ] Per-IP burst limit (sliding window) as well.
- [ ] $25/day spend cap: an atomic `INCRBYFLOAT` per UTC day in Redis, checked before calling the model. Fails closed with a friendly message. Alert at 80%.
- [ ] Uploads: MIME sniffing, size limit, server-side HEIC conversion, and **EXIF stripped** (GPS data can reveal a home address) before storing or sending to any provider.
- [ ] Every Gemini call sends `store: false`. The Interactions API stores requests by default (55 days on paid projects), which breaks the 72h deletion promise.
- [ ] Customer images use `unoptimized` in `next/image`, so no cached copy outlives the original.
- [ ] Private storage bucket, signed URLs with a short TTL (≤ 15 min), no public listing.
- [ ] Scheduled deletion (Vercel Cron, at least hourly): unordered originals + previews after **72h**; ordered files after **30 days**. Deletes storage objects **and** database rows.
- [ ] No image URLs, emails or addresses in logs.
- [ ] PostHog session replay masks all inputs and the upload and preview elements (`ph-no-capture`).
- [ ] Recovery emails only go out when the consent flag is true, and the unsubscribe link works.

**How to verify**
1. Make 3 previews from the same browser, then from incognito, then from another network → the limit holds as designed.
2. Set the daily counter to $24.99 → the next generation is refused before the model is called.
3. Upload a photo with GPS EXIF data → the stored file has none.
4. Backdate a test preview to 73h old, run the cron → the file and the row are gone, and the signed URL returns 403/404.
5. Watch a PostHog replay of an upload → photo and preview are masked.

**Red flags:** limit counted after generation · cap stored in memory instead of Redis · public bucket · deletion that only removes the database row.
