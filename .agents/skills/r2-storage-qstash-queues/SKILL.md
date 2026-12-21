---
name: r2-storage-qstash-queues
description: Private object storage (Cloudflare R2 / Vercel Blob private), Upstash QStash durable queues with App Router signature verification, atomic Redis Lua quotas, and 72h hard-cutoff privacy deletion for Posterlab v2.3. Grounded in upstash/qstash-js (d2e1d46) and upstash/ratelimit-js (936dca7).
---

# Private Storage, QStash Durable Queues & Atomic Quotas (v2.3)

## Verified Source Repos
- **`upstash/qstash-js`** (`d2e1d46`, `src/receiver.ts`, `src/client/`): Web Crypto JWT/SHA-256 signature verification (`Receiver.verify`), durable retries, delayed delivery, and `failureCallback` alerting.
- **`upstash/ratelimit-js`** (`936dca7`, `src/single.ts`, `src/lua-scripts/`): Atomic Redis `EVALSHA` / Lua scripts to eliminate check-then-increment race conditions across serverless instances.
- **Posterlab reference modules:** `reference/v23/src/server/redis.ts`, `reference/v23/src/server/preview-quota.ts`, `reference/v23/src/server/fulfillment-steps.ts`, `reference/v23/src/app/api/jobs/fulfill/route.ts`.

## Non-Negotiable Rules
1. **Zero Local Filesystem Storage in Production:**
   - Never persist uploads, previews, or print masters to `.data/` or `/tmp/` on Vercel.
   - Store all customer uploads, watermarked previews, and 3675×4875 print masters in **private object storage** (Cloudflare R2 private bucket with presigned URLs, or Vercel Blob private).
   - Signed print-master URLs handed to Artelo must live at least **7 days** (not 15 minutes).
2. **QStash Durable Background Jobs:**
   - Preview generation (`/api/jobs/preview`) and order fulfillment (`/api/jobs/fulfill`) run as QStash-triggered endpoints, never long-running inline HTTP handlers.
   - Verify every QStash request with `Receiver.verify({ signature, body, url: PUBLIC_CANONICAL_URL })` — **always verify against the canonical public URL**, never `request.url` (which breaks behind proxies/rewrites).
   - Configure `failureCallback` pointing to `/api/jobs/alert` (email/Slack alert to Viking) so dead-letter jobs never fail silently.
3. **Resumable Step-by-Step Fulfillment (`fulfillment-steps.ts`):**
   - Persist completion of each step independently: `1: meta_purchase` → `2: gift_reveal` → `3: topaz_upscale` (persist `topazProcessId` *before* polling!) → `4: artelo_order` (after 1-hour cancellation window).
   - On QStash retry, skip already-completed steps so we never double-charge Topaz or duplicate Artelo orders.
4. **Atomic Quota Reservation & Rollback (`preview-quota.ts`):**
   - Check session limit (`2`), per-IP daily limit (`10`), and daily micro-USD budget (`$25` = `25_000_000` micro-USD) in **one atomic Redis Lua script**.
   - On ANY AI generation failure or timeout, call `refundPreview()` (idempotent `SET ... NX` guard) so failed previews **NEVER** consume the customer's 2 free previews.
5. **72-Hour Hard Privacy Cutoff & Raw Photo Deletion (Locked v2.3 Policy):**
   - Delete raw uploaded customer photo immediately after EXIF-stripped normalization & preview generation.
   - Unpurchased previews: enforce a **hard 72-hour access cutoff** in the read handler (`if (now > createdAt + 72h) return 410`) AND run a scheduled purge cron to physically delete expired objects from R2/Blob (no 96h drift from daily crons).
   - Purchased orders: retain print files for 30 days for reprint/damage support, then permanently delete.
