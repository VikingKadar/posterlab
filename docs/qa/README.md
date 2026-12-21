# QA evidence — 21 Dec 2026

Captured with Playwright against the local dev server at `http://localhost:3000` in a 390×844 viewport.
The flow used the free mock providers: the portrait is the clearly labelled mock preview, Stripe is simulated, the upscale is the local fallback and the Artelo order is `Ignored` test data. No real money, print, email or ad was touched.

| Screenshot | What it verifies |
|---|---|
| `landing-mobile-390x844.png` | Above the fold: headline, framed sample photo, `$99 · Free US Shipping`, one primary CTA, trust row. |
| `create-mobile-upload.png` | `?style=gallery` preselects + scrolls to upload; `$99 · Free US Shipping · Printed & Framed in the USA` above zone; formats, photo guide, privacy note, previews-left counter. |
| `preview-loading-mobile.png` | Progressive trust loading state with approved status lines and quality facts. |
| `preview-ready-mobile.png` | Watermarked preview in default Black frame after polling reached `ready`. |
| `preview-ready-oak-mobile.png` | Live frame toggle → Natural Oak frame. |
| `preview-order-mobile.png` | $99 / +$15 digital / $149 2-pack order builder, free shipping, Gift Reveal line, total. |
| `checkout-mock-mobile.png` | Local mock checkout for Oak + digital = $114, clearly marked test mode. |
| `success-mobile.png` | Confirmation page with order details, test printer order and Gift Reveal / digital links. |
| `gift-reveal-pdf.png` | Chromium PDF viewer showing the generated 2-page Gift Reveal (cover + inside spread). |
| `preview-limit-mobile.png` | After two previews the upload button is disabled and the approved limit message is shown. |
| `sample-gift-reveal.pdf` | The actual generated mock-order Gift Reveal PDF. |
| `upload-test.jpg` | Pet photo fixture used in the Playwright upload (crop from Posterlab's own press-kit `Epic dog.jpeg`). |

Additional automated checks: `tests/preview-flow.test.ts` performs the same flow in-process and asserts the 3675×4875 @ 300 DPI print master, the 2-page Gift Reveal PDF and idempotent fulfilment; `tests/uploads.test.ts` converts a real HEIC fixture.

## Image asset notes

- `public/images/hero-royal.jpg` — crop from Viking's Posterlab press kit (`Dropbox/PosterLab/Marknad/PR/Presskit PosterLab/Epic dog.jpeg`), labelled "Sample framed portrait".
- `public/images/frame-detail-black.webp` and `frame-detail-oak.webp` — resized Prodigi reference frame details from Viking's Dropbox (`Produkter/Ramar Bilder/...`), labelled as frame details. They are **not** Artelo sample prints; real Artelo sample photography is still pending.
