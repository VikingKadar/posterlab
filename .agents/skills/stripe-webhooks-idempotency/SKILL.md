---
name: stripe-webhooks-idempotency
description: Production Stripe Checkout, webhook signature verification, stale-tab session handling, live-mode guardrails, and decoupled fulfillment for Posterlab v2.3. Grounded in t3dotgg/stripe-recommendations (f525f50) and stripe/stripe-node (82fcffb).
---

# Stripe Webhooks & Idempotency (v2.3)

## Verified Source Repos
- **`t3dotgg/stripe-recommendations`** (`f525f50`, `README.md`): Single source of truth sync pattern, preventing split-brain state between `/success` and `/api/stripe/webhook`, and expiring stale checkout sessions.
- **`stripe/stripe-node`** (`82fcffb`, `examples/webhook-signing/nextjs/app/api/webhooks/route.ts`): Raw `await req.text()` + `stripe.webhooks.constructEvent(rawBody, sig, STRIPE_WEBHOOK_SECRET)` in Next.js App Router.
- **Posterlab reference modules:** `reference/v23/src/app/api/stripe/webhook-v2/route.ts`, `reference/v23/src/server/env-guard.ts`, `reference/v23/src/server/checkout-metadata.ts`.

## Non-Negotiable Rules
1. **Live-Stripe Environment Guard (`assertLiveReady`):**
   - Run `assertLiveReady(process.env)` at checkout creation AND webhook startup.
   - If `STRIPE_SECRET_KEY` starts with `sk_live_`, **NEVER** fall back to mock Artelo/Topaz/Gemini/Redis. Block checkout immediately if any required env var is missing or `ARTELO_ALLOW_LIVE_ORDERS !== "true"`.
2. **Raw Body Signature Verification:**
   - Read raw text via `await req.text()` (never `req.json()` before verification).
   - Verify with `stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET)`. Return `400` on invalid signature.
3. **Every Paid Session Is Persisted (Old-Tab / Stale-Session Rule):**
   - When a user changes frame/package and starts a new checkout, expire the previous open session with `stripe.checkout.sessions.expire(oldSessionId)`.
   - Even if a customer still completes payment in an older browser tab, **ALWAYS save the paid order** (atomic Redis `SET ... NX` / DB upsert keyed by `checkout.session.id`). Never silently drop a paid order; log/alert on mismatch.
4. **Idempotent Enqueue (Never Lose an Order Between Save and Queue):**
   - Persist paid order state first, then enqueue the durable fulfillment job (QStash) **even on duplicate webhook delivery** if fulfillment is not yet marked queued/completed (first delivery may have crashed between DB save and queue publish).
   - Respond `200` within 15 seconds. Do **NOT** run Topaz upscale or Artelo order submission inline inside the Stripe webhook.
5. **Decoupled Purchase Attribution:**
   - Store customer match data (`fbp`, `fbc`, `ip`, `userAgent`, `visitorId`, `sourceUrl`) in Redis keyed by `preview_id` / `checkout_session_id`, with Stripe Checkout `metadata` as fallback (respect Stripe's 50 keys, 40-char key, 500-char value limits — omit overly long values rather than truncating `fbc`/`fbclid`).
   - Step 1 of fulfillment MUST fire Meta CAPI `Purchase` immediately — completely decoupled from Topaz and Artelo health.
6. **1-Hour Cancellation Hold (Locked v2.3 Policy):**
   - Hold physical Artelo submission for **1 hour** (QStash `delay: 3600`) so customers can cancel for a full refund within 1 hour before production begins, while Step 1 (Meta CAPI `Purchase`) and Step 2 (Gift Reveal PDF + confirmation email) run immediately.
