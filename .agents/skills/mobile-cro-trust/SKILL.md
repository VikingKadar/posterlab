---
name: mobile-cro-trust
description: Conversion and trust rules for Posterlab's mobile funnel. Read before touching the hero, preview, package picker, checkout, trust section or exit offer. Includes the AI disclosure, the two-decision package picker and what to show instead of reviews.
---

# Mobile CRO and trust

Posterlab is new and has no reviews. Trust comes from showing the finished portrait first, saying how it is made and naming who answers.

Tags point to the source list. **[P]** is a Posterlab decision.

## Hard rules

1. **Three answers on the first screen:** what is it, what do I get, where do I act. Quote the words on screen that answer each. A missing answer is fixed before anything else. [S1]
2. **Match the ad word for word.** An ad for The Royal opens on The Royal. An ad that says $99 lands on a screen that shows $99. "Close enough" counts as a miss. [S2]
3. **One main action per screen, visible at 390×664.** [S1, S2]
4. **Nothing covers the headline or button.** No chat bubble, no email popup, no offer bar on arrival. [S2]
5. **Never preselect a paid extra.** The digital file starts unchecked. [S1, P]
6. **Only real urgency.** The one allowed deadline is the order-by date, and only when it comes from Artelo and carrier times. No timers, no "3 left". [S1]
7. **Cut words, never facts.** Price, shipping, disclosure and the damage policy stay even when a screen feels long. [S1]
8. **The button stays enabled until the request starts.** Then show a pending state. Errors appear next to the thing that failed and say what to do. [S3]
9. **The server decides the price.** The browser sends choices, never amounts. [P]

## Advice in the source repos that we reject

| The repos suggest | We don't, because |
|---|---|
| "Join 10,000+ customers", star ratings, testimonials near the button | We have none. Inventing them breaks 16 CFR Part 465 |
| Recommended or "Most popular" plan | We have no sales data yet |
| Decoy tier, higher price shown first | $99 is the promise in the ad. It comes first |
| Trust badges beside the submit button | They look like a dropshipping store. We write the fact instead |

Add `aggregateRating` to the JSON-LD only when real, collected reviews exist. [S2, P]

## AI disclosure

It sits directly under the main button in the hero and again above the pay button. Same words both times. At least 14 px, in `text-umber` (6.9:1). Never in a tooltip, accordion or footer only. Never in the headline: we sell the gift, not the tool. [P]

```tsx file=components/ai-disclosure.tsx
export function AiDisclosure({ className = "" }: { className?: string }) {
  return (
    <p className={`text-small text-umber ${className}`}>
      Made with AI from your photo, then printed and framed in the USA.
    </p>
  );
}
```

The FAQ and About page must say the same thing. Never write "our artists", "hand-painted" or "digital artist".

## Package picker: two decisions

1. One portrait or two.
2. Digital file, yes or no.

Frame color is chosen on the portrait itself. It is not a purchase decision and never adds a price.

| Choice | Price |
|---|---|
| One | $99 |
| One + file | $114 |
| Two | $149 |
| Two + file | $164 |

```ts file=lib/pricing.ts
export type Pack = "single" | "two_pack";

const PACK_USD: Record<Pack, number> = { single: 99, two_pack: 149 };
const DIGITAL_USD = 15;

/** Shown in the UI. The server maps the same choices to Stripe Price IDs. */
export function totalUsd(pack: Pack, digital: boolean): number {
  return PACK_USD[pack] + (digital ? DIGITAL_USD : 0);
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const formatUsd = (amount: number) => usd.format(amount);
```

```tsx file=components/package-picker.tsx
"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { AiDisclosure } from "@/components/ai-disclosure";
import { formatUsd, totalUsd, type Pack } from "@/lib/pricing";

const PACKS: { id: Pack; title: string; note: string }[] = [
  { id: "single", title: "One framed portrait", note: "12×16″, ready to hang" },
  { id: "two_pack", title: "Two framed portraits", note: "One to give, one to keep. The second is $50." },
];

const card =
  "flex cursor-pointer touch-manipulation items-center gap-3 rounded-ui border border-rule bg-white px-4 py-3 " +
  "has-checked:border-ink has-checked:ring-1 has-checked:ring-ink " +
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-burgundy";

function PayButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-14 w-full touch-manipulation rounded-ui bg-ink text-[17px] font-semibold text-paper transition-colors duration-150 hover:bg-ink-hover disabled:opacity-70"
    >
      {pending ? "Opening checkout…" : label}
    </button>
  );
}

type Props = {
  previewId: string;
  frame: "black" | "natural_oak";
  /** Server Action. Validates every field and creates the Stripe session. */
  checkout: (form: FormData) => Promise<void>;
  /** Restored from the Stripe cancel URL so nobody starts over. */
  initialPack?: Pack;
  initialDigital?: boolean;
};

export function PackagePicker({ previewId, frame, checkout, initialPack = "single", initialDigital = false }: Props) {
  const [pack, setPack] = useState<Pack>(initialPack);
  const [digital, setDigital] = useState(initialDigital);
  const total = formatUsd(totalUsd(pack, digital));

  return (
    <form action={checkout} className="flex flex-col gap-2.5">
      <input type="hidden" name="preview_id" value={previewId} />
      <input type="hidden" name="frame_color" value={frame} />

      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">How many portraits?</legend>
        {PACKS.map((p) => (
          <label key={p.id} className={card}>
            <input
              type="radio"
              name="pack_type"
              value={p.id}
              checked={pack === p.id}
              onChange={() => setPack(p.id)}
              className="size-5 shrink-0 accent-ink outline-none"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{p.title}</span>
              <span className="block text-small text-umber">{p.note}</span>
            </span>
            <span className="font-serif text-[22px] font-medium tabular-nums">{formatUsd(totalUsd(p.id, false))}</span>
          </label>
        ))}
      </fieldset>

      <label className={card}>
        <input
          type="checkbox"
          name="digital_bump"
          checked={digital}
          onChange={(e) => setDigital(e.target.checked)}
          className="size-5 shrink-0 accent-ink outline-none"
        />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Keep the digital file too</span>
          <span className="block text-small text-umber">For your lock screen, and for Grandma.</span>
        </span>
        <span className="font-medium tabular-nums">+$15</span>
      </label>

      <div className="mt-2 border-t border-rule pt-4">
        <PayButton label={`${pack === "two_pack" ? "Frame them both" : "Frame it"} for ${total}`} />
        <p className="mt-3 text-small text-umber">Free US shipping. Arrives damaged? We replace it free.</p>
        <AiDisclosure />
      </div>
    </form>
  );
}
```

`outline-none` on the inputs is safe here because the card draws the focus ring.

**Two portraits:** both use the approved portrait by default. If the customer has two previews, let them choose one for each frame before checkout. If the server receives only one `preview_id`, print it twice.

## Instead of reviews

```tsx file=components/trust-table.tsx
const ROWS = [
  ["Before you pay", "You see the finished portrait. Two free previews, no card."],
  ["How it’s made", "With AI, from your photo. Printed and framed in the USA."],
  ["If it’s damaged", "Send a photo within 14 days. We send a new one, free."],
] as const;

export function TrustTable({ founderName, supportEmail }: { founderName: string; supportEmail: string }) {
  return (
    <section className="px-5 py-14 lg:px-16">
      <h2 className="font-serif text-h2 text-balance lg:text-h2-lg">We’re new. So see it first.</h2>
      <dl className="mt-5 max-w-2xl border-b border-rule">
        {ROWS.map(([term, text]) => (
          <div key={term} className="border-t border-rule py-3 sm:grid sm:grid-cols-[170px_1fr]">
            <dt className="font-semibold">{term}</dt>
            <dd className="text-umber">{text}</dd>
          </div>
        ))}
        <div className="border-t border-rule py-3 sm:grid sm:grid-cols-[170px_1fr]">
          <dt className="font-semibold">Who answers</dt>
          <dd className="text-umber">
            {founderName}, who runs Posterlab.{" "}
            <a href={`mailto:${supportEmail}`} className="text-ink underline underline-offset-4 hover:text-burgundy">
              {supportEmail}
            </a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
```

Follow it with our own phone photos of the sample prints: frame corner, back with the hanger, the box. No stock photos, no AI people, no staged reactions. [P]

## The wait

- Put the customer's own photo in the frame at once.
- The bar eases toward 90 % and finishes only when the image arrives.
- Text comes from `create.loading.timeline`. Never name a step we are not doing.
- Announce the result with `aria-live="polite"`. [S3]
- After 45 seconds, stop and offer a retry that does not use up a preview.

## The $29 digital file

Show it only when the customer closes the preview or in the recovery email, until the cutoff date. One plain dialog, once per session, with a close button as clear as the offer. Never on arrival.

## Before you open a PR

- [ ] 390×664 screenshot of the ad's landing page passes the three answers test.
- [ ] Count and report before and after: words, filled buttons, other exits, steps to the preview. [S1]
- [ ] All four totals are right: 99, 114, 149, 164. The Stripe session matches each one.
- [ ] Changing the amount in the browser does not change what Stripe charges.
- [ ] The digital file is unchecked on first load.
- [ ] Cancel in Stripe and return: portrait, frame and package are still selected.
- [ ] The AI line is visible under both buttons without tapping anything.
- [ ] No `aggregateRating`, star, timer or "popular" anywhere in the diff.

## Sources

| Tag | Repo and commit | What we took |
|---|---|---|
| S1 | github.com/coreyhaines31/marketingskills `90606af` | Three answers test, before/after counts, real scarcity only, no pre-checked opt-ins |
| S2 | github.com/boringmarketer/boring-marketing-skills `bd5aaed` | First screen at 390×664, literal ad match, no hardcoded review data |
| S3 | github.com/vercel-labs/agent-skills `18e8440` | Form, error and live-region rules |
| S4 | github.com/shadcn-ui/ui `b37b8de` | Choice-card pattern behind the package picker |

---

## Council Reconciliation — Commit-Pinned Repo References & PR #3 Migration Checks

> Reconciled on 22 Dec 2026: preserves all v2.4 rules above (Safari 390×664 CTA visibility, no uppercase eyebrows, no button arrows, mandatory Gemini `store: false`, backend `$164` support, zero customer-facing `archival` claims) alongside the commit-pinned GitHub references and PR #3 migration fixes below.

# Posterlab v2.3 · Mobile purchase contract

Read the target branch's AGENTS.md, posterlab-rules, cro-checklist and tracking-events first. Inspect src/lib/product.ts and actual checkout handlers. Treat the owner's v2.3 package matrix below as the requested target. Report stale locks before shipping. Keep the existing analytics naming contract or explicitly migrate every consumer.

## 1. Establish trust before the upload

Follow editorial-ui-components for typography and spacing. US English, USD, one pet per portrait, one 12×16-inch size. Use this sequence on both the homepage and style-specific entry routes.

1. Show an actual Artelo sample and the corresponding source photo. Label a simulated wall view as a preview. Provide a real close-up of the frame and paper. Keep comparison crops consistent.
2. Place the $99 framed price, dimensions and free US shipping before the user selects a photo. When a style is preselected, retain a small example and a visible change-style action.
3. Use one primary action per step. Under each entry or generation CTA, immediately show a short, plain AI disclosure. Carry a condensed version under the final order CTA. Never require opening a tooltip, FAQ or privacy page to see it.
4. Bind the disclosure with `aria-describedby` and a unique ID per control. Use at least 14px text, 20px line height and readable contrast. Do not truncate. When there is insufficient height, let content scroll.
5. Link to verified photo retention and deletion details separately. Do not promise deletion from all processors in 72 hours without evidence. Avoid absolute timing, delivery and training promises until the relevant services and terms are confirmed.

Example structure for the approved US copy catalog. The string is a review draft. Adjust the tense after generation.

```tsx
<div className="space-y-2">
  <button type="submit" aria-describedby="generate-ai"
    className="min-h-13 w-full rounded-[4px] bg-ink px-5 py-3 font-semibold text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine">
    Preview my portrait
  </button>
  <p id="generate-ai" className="text-center text-sm leading-5 text-muted">
    AI creates your portrait from your photo. You see it before you pay.
  </p>
</div>
```

No invented reviews, stars, customer counts, press logos, fake sales or unsupported bestseller labels. Do not use prior supplier photos to imply Artelo fulfillment. Confirm material claims against the actual SKU. MattePoster is not evidence of archival paper. Say oil-painting style when describing the look. Pair each factual claim with proof or remove it.

## 2. Keep the four-step flow usable

| Component | State and recovery |
|---|---|
| StyleEntry | Accept gallery, scandinavian or royal from the existing deep link. Valid selection skips the style grid. Invalid input returns to three visual choices. No account or email wall. |
| PhotoInput | Offer library and file picker. Explain one pet, visible eyes and unclipped ears. Validate file size and type against the server. Normalize HEIC/orientation, show crop and preserve style on error. Keep errors beside the field and accessible. |
| PreviewProgress | Show actual job state via polite live region. Reserve the preview area. Avoid fictitious progress or performance guarantees. Offer a resume path for slow jobs without starting another request. |
| PreviewCompare | Render the chosen watermarked image at 3:4 with original comparison and protected zoom. Keep both successful attempts available. Charge quota only once per usable result, max two. Never count toggles, duplicate submits or technical failures. |
| FramePicker | Separate Black and Natural Oak labeled radios. Default black. Change frame locally without a generation, network round trip or change to approved image ID. |
| PackagePicker | Display only the two purchase decisions below. Show the complete subtotal before starting Stripe. |
| GiftReveal | Free printable announcement for framed purchases. Show as an included benefit. Do not insert an extra step or imply that it includes the paid high-resolution file. |
| CheckoutReturn | On cancel restore approved preview, frame, quantity and digital selection from server state. On success verify payment before showing downloads. Refresh must never duplicate payment or production. |

## 3. Two decisions, four valid outcomes

Use one controlled selection with `frame: "black" | "oak"`, `pack: "single" | "two_pack"` and `digitalBump: boolean`. Default to single, black and unchecked. Never infer a variant from displayed copy.

**Decision one.** One native fieldset with a legend and two same-name radios. Make the whole label tappable. One framed portrait costs $99. Two identical framed portraits cost $149, same artwork, same frame, same US address. Show $49 saved versus two $99 singles. The incremental charge is $50.

**Decision two.** One independent native checkbox to include one high-resolution digital file for $15 per order. Keep the selection when switching quantity. No preselection. Do not multiply by frame count. Use a single live subtotal with tabular digits and one CTA. Announce total changes politely. Keep the $29 digital-only fallback out of this selector.

| pack | digitalBump | Stripe subtotal in cents | Display | Physical units | Digital files |
|---|---|---:|---:|---:|---:|
| single | false | 9900 | $99 | 1 | 0 |
| single | true | 11400 | $114 | 1 | 1 |
| two_pack | false | 14900 | $149 | 2 | 0 |
| two_pack | true | 16400 | $164 | 2 | 1 |

**Critical migration.** In the inspected feat/locked-valentine-2027 snapshot, parseOrderSelection rejects two_pack plus digitalBump and quoteOrder returns early for a pair. Support the combination in validation, server quoting, line items, fulfillment entitlement, receipt, tracking and tests in the same release. Until this passes, do not expose a broken $164 option.

- Compute cents server-side from trusted product constants. Use `(pack === "two_pack" ? 14900 : 9900) + (digitalBump ? 1500 : 0)` as the test oracle. Never trust a client-supplied amount.
- One pair line at 14900 plus one optional digital line at 1500. Physical quantity comes from the order selection, not the number of Stripe lines. Show applicable taxes separately.
- Single-submit guard during the network request. On failure keep the approved image and all selections. Offer available wallets and card fallback. Never guarantee wallet visibility on every device.

## 4. Measure and release

- Keep preview request, successful generation, visible decoded result and technical failure distinguishable. Use existing names where present. Count unique visitors reaching each step, independent of repeated toggles. Report preview-viewed to paid conversion separately from generated to viewed.
- A price or frame toggle is a variant change. Checkout begins on creation of a valid Stripe session. Record paid orders from verified payment independently of production. If browser and server report Purchase, share a stable order event ID. Never send photos, private URLs, email in analytics properties or unmasked checkout recordings.
- At $1.20 per outbound click and 90% click-to-visit, 4% visit-to-paid means $33.33 CPA. Use this as a planning scenario. Check actual contribution per click and physical CPA before declaring a creative successful. Twenty-five purchases are insufficient evidence for small pricing differences.
- At 390×844, Safari and in-app browsers, test both frames × all four rows. Verify quote, checkout, receipt, entitlement and fulfillment. Switch $114 → $164 → $114 without losing the digital file. Toggle it off and verify $99. Test expired links, two successful previews plus a rejected third, a failed job plus retry, wallet absence, declined card and back navigation.
- Verify 44px targets, visible focus, native arrow keys for radios, Space for the checkbox, no keyboard obstruction, no color-only selection, no surprise paid option. Capture evidence and report untested paths explicitly.

[Artelo paper specifications](https://help.artelo.com/en/articles/13862529-choosing-the-right-paper-type)

## Pinned implementation references · 2026-12-22

- [coreyhaines31/marketingskills / SKILL.md](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/cro/SKILL.md) — CTA hierarchy, evidence and friction audit.
- [coreyhaines31/marketingskills / SKILL.md](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/copywriting/SKILL.md) — concrete claims and action-specific copy.
- [coreyhaines31/marketingskills / form.md](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/cro/references/form.md) — form validation and error recovery.
- [radix-ui/primitives / radio-group.tsx](https://github.com/radix-ui/primitives/blob/72b4895e768dd6d54ba7e737413b0e48baad43a3/packages/react/radio-group/src/radio-group.tsx) — single selection, focus and keyboard semantics.
- [Shopify/hydrogen / product.ts](https://github.com/Shopify/hydrogen/blob/e9462998502981c1aeadd82dfb61c17ddccbf54d/examples/nextjs/lib/product.ts) — typed product form state.
- [Shopify/hydrogen / ProductForm.tsx](https://github.com/Shopify/hydrogen/blob/e9462998502981c1aeadd82dfb61c17ddccbf54d/examples/hydrogen-classic/app/components/ProductForm.tsx) — pending, unavailable and selected variant states.
