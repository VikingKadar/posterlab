# Posterlab growth pack

The four offers share the server quote in `src/lib/product.ts`. Product pages, structured data, the sitemap and the offline Merchant draft read `src/lib/catalog.ts`. All product links work without an upload. A digital offer opens the appropriate quantity and explains how to add the file. The checkbox starts clear. A saved checkout selection takes precedence on return.

| SKU | Path | Price |
| --- | --- | ---: |
| PL-1216-SINGLE | /products/custom-pet-portrait-single | $99 |
| PL-1216-SINGLE-DIGITAL | /products/custom-pet-portrait-single-digital | $114 |
| PL-1216-TWO-PACK | /products/custom-pet-portrait-two-pack | $149 |
| PL-1216-TWO-PACK-DIGITAL | /products/custom-pet-portrait-two-pack-digital | $164 |

## Build the campaign drafts

Run `npm ci`, then `npm run growth:build`. The command runs locally and writes three files under `build/growth/`. It has no upload or scheduling step.

- `merchant-HOLD.tsv` contains four out-of-stock rows. Links point to the proposed posterlab.ai URLs. The four JPEGs are visualizations for review. Check representation, eligibility of bundles and matching pairs, shipping coverage, digital terms and the proposed replacement label with the merchant account before any release.
- `pinterest-calendar-HOLD.csv` contains the 25 titles, captions, five board names, visual briefs, keywords, local Eastern and UTC times, and tracked destinations from the supplied plan. Each link has a distinct utm_content key.
- `pinterest-bulk-HOLD.csv` keeps the supplied upload columns, including empty media URLs. The titles and captions omit the conditional timing claim. Supply cleared artwork and test each public URL first. Where a brief calls for a transformation, use the authorized photo and the corresponding real output. Shift expired slots in `content/growth/pins.json` before rebuilding. Dates in the bulk file are UTC.

The source copy is in `content/growth/`. Treat both drafts as held even after the storefront opens. Verify the public domain, media, rights, logged-out pages, real checkout, shipping, support and published policy independently. Never upload a HOLD file as-is.

## Storefront state

`POSTERLAB_STOREFRONT_LIVE` defaults to false. It controls public availability and the staging banner only. It cannot turn on Stripe, generation, printing or indexing. Keep it off until the storefront has been verified. Preview deployments retain their warning. Existing live integration and checkout safeguards still apply. Keep live credentials out of staging.

## Test locally

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. The separate Redis test suite requires an isolated disposable instance. Use local mock integrations for browser testing.

At 390×664, try /create with each style deep link. Check that the selected thumbnail, price, preview button and AI disclosure are visible. Test an unsupported upload and a large JPEG. Check the pending, disconnected, failed and ready states. Switch frame and quantity, add and remove the digital file, then return from checkout. Check the saved selection and verify that the Gift Reveal download is only offered after payment and PDF generation. Test with clipboard permission denied and with an expired link. Real iPhone Safari and production integrations require separate validation.

## Image sources

The three sample portraits were generated with the built-in OpenAI image generation tool from the text prompts below. No customer photos or sample order data were used. Each WebP is a 960×1280 export. The four 1600×1600 JPEGs in `public/images/products/` show the Gallery sample rendered with a simulated black frame. Digital packages show a file icon containing the same artwork. Both image sets carry the IPTC DigitalSourceType value `trainedAlgorithmicMedia`. These are design examples. Physical samples and production output still need comparison and approval.

### public/images/sample-gallery.webp

Vertical 3:4 full-bleed standalone pet portrait artwork for a curated fine-art pet print boutique. One pet only, head and upper chest, eyes near 42% height, natural pose, leave a little air above both fully visible ears. Distinct tactile brushwork, exquisite fur detail and accurate anatomy, soulful and recognizable even as a thumbnail. No frame, border, letters, ornaments in the background, signature, text, watermarks or room. The Gallery. An affectionate copper-gold golden retriever, deep brown eyes and soft floppy ears, mouth closed, head slightly turned and gaze at the viewer. Classical oil portrait, warm window light from the upper left brings out the luminous russet curls against a rich dark olive umber painted backdrop, subtle amber highlights. No collar or clothing.

### public/images/sample-scandinavian.webp

Vertical 3:4 full-bleed standalone pet portrait artwork for a curated fine-art pet print boutique. One pet only, head and upper chest, eyes near 42% height, natural pose, leave a little air above both fully visible ears. Distinct tactile brushwork, exquisite fur detail and accurate anatomy, soulful and recognizable even as a thumbnail. No frame, border, letters, ornaments in the background, signature, text, watermarks or room. The Scandinavian. A graceful silver-gray and white tabby cat with sage green eyes, pink nose, natural fine whiskers and white bib, facing slightly right. Light, contemporary Scandinavian gouache painting on ivory, quiet warm whites and muted grey taupe, restrained soft edges, gentle daylight and a plain pale oat background. No collar or clothing.

### public/images/sample-royal.webp

Vertical 3:4 full-bleed standalone pet portrait artwork for a curated fine-art pet print boutique. One pet only, head and upper chest, eyes near 42% height, natural pose, leave a little air above both fully visible ears. Distinct tactile brushwork, exquisite fur detail and accurate anatomy, soulful and recognizable even as a thumbnail. No frame, border, letters, ornaments in the background, signature, text, watermarks or room. The Royal. A dignified tricolor cavalier King Charles spaniel with silky black ears, white blaze and chestnut brows, wearing a regal deep burgundy velvet ceremonial military jacket with antique gold embroidered trim, standing collar, and epaulettes. Traditional European court oil painting with a dark smoky teal backdrop and soft directional light from upper left. No crown, no human hands.
