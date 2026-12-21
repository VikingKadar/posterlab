---
name: image-pipeline-artelo-3675
description: End-to-end Posterlab v2.3 image pipeline: sharp EXIF/GPS stripping, Gemini Nano Banana 3 (2K 3:4, store:false), Topaz async upscale to 3675x4875 @ 300 DPI, and Artelo Open API order/price-check integration. Grounded in lovell/sharp (c9234b9) and verified Artelo/Gemini/Topaz schemas.
---

# Image Pipeline & Artelo 3675×4875 Print Master (v2.3)

## Verified Source Repos & Schemas
- **`lovell/sharp`** (`c9234b9`, `docs/src/content/docs/api-output.md`, `api-input.md`): `.autoOrient()` bakes EXIF orientation; omitting `.withMetadata()` / `keepExif` strips ALL EXIF, GPS, and XMP metadata by default.
- **Posterlab reference modules:** `reference/v23/src/server/photo.ts`, `reference/v23/src/server/gemini-images.ts`, `reference/v23/src/server/portrait-prompts.ts`, `reference/v23/src/server/artelo-client.ts`, `docs/v23/3-PROMPTER-OCH-TEST.md`.

## Non-Negotiable Rules
1. **EXIF/GPS Stripping & Free Technical Gate (`photo.ts`):**
   - Convert HEIC to JPEG first, then run `sharp(buf, { failOn: "error", limitInputPixels: 80_000_000 }).autoOrient().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).toColourspace("srgb").jpeg({ quality: 92, chromaSubsampling: "4:4:4" })` — **WITHOUT** `.withMetadata()`.
   - Run free technical checks (min short edge 700 px, luma, sharpness) before spending any paid AI call.
2. **Gemini Nano Banana 3 — 2K Preview Lock (`gemini-images.ts`):**
   - Model: `gemini-nano-banana-3`, `aspect_ratio: "3:4"`, `image_size: "2K"` (`1752×2336`, `$0.0504`, ~2.1× upscale to print instead of 4.25× from 1K), `mime_type: "image/png"`.
   - Pass `store: false` on **every** API call (paid tier required) so Google does not retain customer pet photos.
   - Reserve `$0.13` (`130_000` micro-USD) per preview in atomic quota; refund quota immediately on any generation failure.
   - Keep face/ears inside safe margins (print aspect `0.7538` vs `0.7500` crops ~0.5% height).
3. **Topaz Async Upscale to Exact Artelo Bleed Spec:**
   - Endpoint: `POST https://api.topazlabs.com/image/v1/enhance/async` (`X-API-Key`), model `Upscale High Fidelity V3`, `output_width=3675`, `output_height=4875`, `crop_to_fill=true`.
   - Persist `topazProcessId` **before** polling so retries never pay twice. Download and copy to private R2/Blob immediately (Topaz download link expires in 1 hour).
4. **Artelo Open API & FTC Paper/Frame Lock (`artelo-client.ts`):**
   - **Exact print master:** `3675 × 4875 px @ 300 DPI` (`12.25" × 16.25"`, starting at `-37.5 px` bleed per Artelo API schema). Never send `3600 × 4800`.
   - **FTC Paper Lock:** Artelo `MattePoster` (195 gsm) is explicitly **`Archival: No`**. NEVER use the word `"archival"` in any customer-facing copy, UI, FAQ, email, or ad (use `"matte gallery paper"` or `"195 gsm matte poster paper"`).
   - **Frame Lock:** Use `BlackOak` / `NaturalOak` in API; in customer copy use `"wood frame"` / `"oak frame"` unless Artelo confirms solid wood in writing.
   - **Holiday fees & idempotency:** Read `holidayFees` in Artelo `price-check`; keep `orderId <= 40 chars`, omit customer `email` if `> 50 chars`, use a separate prefix for `isTestOrder: true` (test `orderId`s remain occupied), and on HTTP 400 duplicate look up the existing order before treating it as an error.
   - **Webhook:** Verify `x-artelo-signature` (HMAC-SHA256 hex of raw body) and respond within 10s.
