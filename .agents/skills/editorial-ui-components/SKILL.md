---
name: editorial-ui-components
description: Posterlab's UI components in Next.js App Router and Tailwind v4. Read before building or changing any page, section or component. Covers palette, Newsreader and Instrument Sans, the wall and frame preview, the mobile hero and the patterns that make a page look AI-generated.
---

# Editorial UI components

The page is a wall. The portrait is the only thing that gets to stand out.

Tags: **[S1]** etc. point to the source list at the bottom. **[P]** is a Posterlab decision, not something a repo recommends.

Tokens live in `app/globals.css`. Copy lives in `content/site-copy.json`. Never hardcode a hex value or marketing copy in a component. The code below shows copy inline only so it can be read on its own.

## Hard rules

1. **One filled button per screen.** It is `bg-ink text-paper`. Burgundy is never a button. [S4, P]
2. **The main button must be visible at 390×664.** 390×844 is the phone; 664 px is what is left inside Safari's bars. [S5]
3. **Server Components by default.** Add `"use client"` only to the upload, the frame switcher and the package picker. Pass them only the fields they use. [S3]
4. **Selection is real form state.** Use native `<input type="radio">` and `has-checked:` on the label. Label and control share one tap area. [S1, S3]
5. **Tap targets are at least 44 px high. Text is at least 14 px,** except the "The original" caption. [S4, P]
6. **Prices use** `Intl.NumberFormat("en-US")` and `tabular-nums`. Vercel Commerce passes `undefined` as locale and then needs `suppressHydrationWarning`; a fixed locale avoids the mismatch. [S2, S3]
7. **Every image has fixed proportions.** The hero image gets `fetchPriority="high"` and `loading="eager"`. Everything below is lazy. [S3]
8. **Customer images are always `unoptimized`.** Otherwise `next/image` can keep a cached copy after we have deleted the original. [P]
9. **Animate only `transform`, `opacity` or a named color.** Never `transition-all`. Respect `prefers-reduced-motion`. [S3]
10. **Keep a visible focus ring.** It is set in `globals.css`. Never write `outline-none` without a replacement. [S3]

## What gives an AI page away

Anthropic's own design skill lists **cream background + display serif + one warm accent** as the most common AI look [S6]. That is close to our palette. We keep it because it is the brand, so everything else has to be specific:

| Do not use | Use instead |
|---|---|
| ALL CAPS label above headings | Nothing. The heading stands alone. The logo is the only spaced caps |
| `A · B · C` strings | A normal sentence with commas |
| `→` after button text | Just the words |
| One italic or colored word in a headline | The whole line in one style |
| 01 / 02 / 03 markers | Only for the three real steps in How it works |
| Identical rounded cards with soft gray shadow | Open rows, or images on the wall. The frame is the only thing with a shadow |
| Gradients, blurs, icons in circles, emoji | Paper, ink, thin rules |
| Fade-up on every section | One moment: the portrait appearing |
| Hairlines everywhere | Rules only in the trust table and between buttons and content |

Test: hide the logo and the portrait. If the page could sell software, redo it.

## Type

| Role | Classes |
|---|---|
| H1 | `font-serif text-h1 lg:text-h1-lg text-balance` |
| H2 | `font-serif text-h2 lg:text-h2-lg text-balance` |
| Price | `font-serif text-price font-medium tabular-nums` |
| Body | `text-body lg:text-body-lg text-umber max-w-[60ch]` |
| Small | `text-small text-umber` |

Use sentence case for headings and buttons. Vercel's guidelines say Title Case [S3]; we differ on purpose because it reads calmer. [P]

```ts file=lib/fonts.ts
import { Instrument_Sans, Newsreader } from "next/font/google";

export const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
  display: "swap",
});

export const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});
```

```tsx file=app/layout.tsx
import type { Metadata, Viewport } from "next";
import { instrumentSans, newsreader } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Custom Framed Pet Portrait | Posterlab",
};

export const viewport: Viewport = { themeColor: "#FAF9F6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-US" className={`${newsreader.variable} ${instrumentSans.variable}`}>
      <body className="bg-paper font-sans text-body text-ink antialiased">{children}</body>
    </html>
  );
}
```

## Wall and frame

One component for the hero, the loading screen, the reveal and the examples. The frame color is CSS, so switching is instant.

```tsx file=components/wall-frame.tsx
import Image from "next/image";

export type FrameColor = "black" | "natural_oak";

type Props = {
  src: string;
  alt: string;
  frame: FrameColor;
  /** Outer frame width in px. 160 in the hero, 256 on the reveal. */
  width: number;
  /** First image on the page. */
  eager?: boolean;
  /** True for anything made from a customer's photo. */
  customerImage?: boolean;
  /** The small original photo, bottom left. */
  children?: React.ReactNode;
};

export function WallFrame({ src, alt, frame, width, eager, customerImage, children }: Props) {
  return (
    <div className="relative flex justify-center bg-wall pt-5 pb-14">
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-7 border-t-[6px] border-linen bg-[#B99F7F]" />
      <div className="frame relative" data-frame={frame} style={{ width }}>
        <div className="moulding transition-colors duration-150 motion-reduce:transition-none">
          <Image
            src={src}
            alt={alt}
            width={876}
            height={1168}
            sizes={`${width}px`}
            unoptimized={customerImage}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
```

- No sofa, plant or generated living room behind it. [P]
- Do not draw fake glass reflections. Show the real acrylic in photos of the sample print. [P]
- The Scandinavian preselects `natural_oak`. The other styles preselect `black`. [P]

## Mobile hero

Order is fixed: logo, wall, headline, one sentence, price, button, AI line. Price comes before the button.

```tsx file=components/hero.tsx
import Image from "next/image";
import Link from "next/link";
import { AiDisclosure } from "@/components/ai-disclosure";
import { WallFrame } from "@/components/wall-frame";

export function Hero({ portraitSrc, originalSrc }: { portraitSrc: string; originalSrc: string }) {
  return (
    <section className="lg:grid lg:grid-cols-2 lg:items-center">
      <WallFrame src={portraitSrc} alt="Framed portrait of a dog hanging on a wall" frame="black" width={160} eager>
        <figure className="absolute bottom-3 left-5 bg-white p-1 shadow-frame">
          <Image src={originalSrc} alt="The phone photo it was made from" width={64} height={64} className="size-16 object-cover" />
          <figcaption className="pt-0.5 text-center text-[11px]">The original</figcaption>
        </figure>
      </WallFrame>
      <div className="px-5 pt-5 lg:px-16">
        <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">Their favorite face, framed for Valentine’s.</h1>
        <p className="mt-2 max-w-[60ch] text-umber">See your dog or cat’s finished portrait before you pay a cent.</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="font-serif text-price font-medium tabular-nums">$99</span>
          <span className="text-small">framed, 12×16″, free US shipping</span>
        </p>
        <Link
          href="/create"
          className="mt-3 flex h-[54px] touch-manipulation items-center justify-center rounded-ui bg-ink text-[17px] font-semibold text-paper transition-colors duration-150 hover:bg-ink-hover lg:max-w-sm"
        >
          See their portrait free
        </Link>
        <AiDisclosure className="mt-2.5 lg:max-w-sm" />
      </div>
    </section>
  );
}
```

`AiDisclosure` is defined in the `mobile-cro-trust` skill.

## Before you open a PR

- [ ] Screenshot at 390×664: headline, price, main button and AI line are all visible.
- [ ] Screenshot at 390×844, 768 and 1280. No horizontal scroll.
- [ ] Tab through the page. The focus ring is always visible.
- [ ] Zoom text to 200 %. Nothing is cut off.
- [ ] Search the diff for `transition-all`, `uppercase`, `gradient`, `rounded-xl`, `shadow-md`, `→`. All should be gone.
- [ ] Exactly one element on the screen has `bg-ink`.

## Sources

| Tag | Repo and commit | What we took |
|---|---|---|
| S1 | github.com/shadcn-ui/ui `b37b8de` | The choice-card idea: the label is the card and reacts to its checked control |
| S2 | github.com/vercel/commerce `f7521d5` | App Router structure, AVIF/WebP, and what to avoid in its price component |
| S3 | github.com/vercel-labs/agent-skills `18e8440` | Interface guidelines and React performance rules |
| S4 | github.com/coreyhaines31/marketingskills `90606af` | One main action, 44 px targets |
| S5 | github.com/boringmarketer/boring-marketing-skills `bd5aaed` | The 390×664 visible area |
| S6 | github.com/anthropics/skills `c82f95b` | The list of AI design tells |

---

## Council Reconciliation — Commit-Pinned Repo References & PR #3 Migration Checks

> Reconciled on 22 Dec 2026: preserves all v2.4 rules above (Safari 390×664 CTA visibility, no uppercase eyebrows, no button arrows, mandatory Gemini `store: false`, backend `$164` support, zero customer-facing `archival` claims) alongside the commit-pinned GitHub references and PR #3 migration fixes below.

# Posterlab v2.3 · Editorial interface

Read the target branch's AGENTS.md, package.json, src/app/layout.tsx and globals.css first. Pair with mobile-cro-trust for buying interactions. Use approved US English content keys. Style names, dimensions, palette and mobile layout below are Posterlab decisions. The references support implementation choices.

## Integrate without breaking the existing site

The inspected feat/locked-valentine-2027 snapshot has Next 15.5.31, React 19, Instrument Serif and Inter, with no Tailwind dependency. Check the actual target before editing. A class string alone will have no effect without compiled CSS.

- If adding Tailwind v4 is in scope, use tailwindcss, @tailwindcss/postcss and postcss. Merge the plugin into the existing PostCSS config. Import Tailwind once in global CSS. Review Preflight effects on current forms, images and headings before shipping. Keep full, literal class names in source.
- For an existing v3 project use theme.extend with equivalent values. For a CSS-only project without permission to migrate, use the same CSS variables and dimensions in the existing stylesheet. Do not mix v3 and v4 setup.
- Retain the existing layout's skip link, metadata, analytics, test banner, navigation and indexing controls. Replace only the font bindings. Check for legacy font variables and migrate consumers in the same change.

```tsx
import { Newsreader, Instrument_Sans } from "next/font/google"

const display = Newsreader({ subsets: ["latin"], display: "swap", variable: "--pl-news" })
const sans = Instrument_Sans({ subsets: ["latin"], display: "swap", variable: "--pl-instrument" })

// Apply both variable classes to the existing html or body, including portal descendants.
const fontClasses = [display.variable, sans.variable, "font-sans"].join(" ")
```

```css
@import "tailwindcss";

@theme inline {
  --font-display: var(--pl-news), Georgia, serif;
  --font-sans: var(--pl-instrument), Arial, sans-serif;
  --color-paper: #FAF9F6;
  --color-ink: #1C1C1C;
  --color-wine: #6B2D38;
  --color-muted: #5A5651;
  --color-rule: #E8E4DC;
}
```

Confirm the installed Next font module exports both families before shipping. If build-time font downloads are unavailable, use licensed local WOFF2 assets via next/font/local with the same variables. Verify actual computed families after hydration.

## Component recipes

Use Server Components for the frame of the page, static gallery, delivery facts and FAQ. Isolate upload, preview switching and package state in small client components. Pass serializable props. Keep provider secrets and image originals on the server.

| Surface | Literal classes and behavior |
|---|---|
| Page | `min-h-svh bg-paper text-ink font-sans antialiased` |
| Header | `mx-auto flex h-14 max-w-6xl items-center justify-between px-5 md:h-16 md:px-10` |
| Wordmark | `font-display text-[21px] font-medium tracking-[0.12em]` with uppercase brand text |
| Hero | `mx-auto grid max-w-6xl items-center gap-5 px-5 pt-3 pb-10 md:grid-cols-2 md:gap-12 md:px-10 md:py-16`. Photo first in DOM. |
| H1 | `text-balance font-display text-[clamp(2.25rem,9.5vw,3rem)] leading-[1.04] font-medium tracking-[-0.025em] md:text-[3.75rem]` |
| Body / caption | `text-base leading-6` / `text-sm leading-5 text-muted` |
| Price | `font-sans text-lg font-semibold tabular-nums` |
| Primary | `inline-flex min-h-13 w-full items-center justify-center rounded-[4px] bg-ink px-5 py-3 text-base font-semibold text-paper transition-colors hover:bg-wine focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none` |
| Style rows | `grid grid-cols-[88px_1fr_auto] items-center gap-4 border-b border-rule py-4`. One link per row. |
| Sticky purchase area | `sticky bottom-0 z-20 border-t border-rule bg-paper pt-3 pb-[max(12px,env(safe-area-inset-bottom))]`. Reserve space for its measured height. |

Use an anchor/Next Link for navigation and a button with explicit type for an action. Preserve loading, disabled, focus and invalid states if adapting shadcn. Do not add a component library for a single button.

## Photography contract

Use one real Artelo sample and the corresponding source photo. Keep one inline caption tied to the image. Keep the hero and heading on the paper background. Avoid layered cards, gradients, pill labels, ornamental stars, fake review strips and repeated shadows. Use wine for focus, selected controls and one editorial accent. Let a real detail shot follow the hero.

```tsx
import Image, { type StaticImageData } from "next/image"

export function SamplePhoto({ src, alt }: { src: StaticImageData, alt: string }) {
  return (
    <figure className="relative aspect-[5/4] w-full overflow-hidden md:aspect-[4/5]">
      <Image src={src} alt={alt} fill priority
        sizes="(min-width: 1152px) 512px, (min-width: 768px) calc(50vw - 64px), calc(100vw - 40px)"
        className="object-cover object-center" />
    </figure>
  )
}
```

This is a Next 15 LCP room photograph. Compose for both crops with the entire frame intact. Use different art-directed sources if needed. Only the LCP image gets priority. In Next 16+ check the project's preload strategy. For approved artwork always use `relative aspect-[3/4]` and `object-contain`. Frame, wall, lighting and preview watermark live outside the print art. Zoom must use a protected, watermarked derivative.

## Acceptance

1. At 390×844 CSS pixels, expect 350px of inner width and a 350×280 room photo. Aim for 56px header, headline within two lines, $99, size, shipping, one primary action and disclosure visible before scroll at default text size. Shorten approved copy or reduce surrounding whitespace before shrinking type.
2. At 320×568, 375×812, 430×932 and 1440×900 allow vertical scroll. No cut-off ears, horizontal overflow, hidden labels or sticky overlays covering focus. Test 200% zoom, reduced motion and keyboard traversal.
3. On /create omit global navigation only through the existing route layout. Use 48px compact header and 44px minimum interactive targets. Recheck with browser chrome and keyboard open.
4. Verify the build, selected fonts, image sizes, no duplicate hero request and no layout shift on load. Record screenshots and measured LCP, CLS and INP separately from targets. Suggested targets are 1.8 s, 0.05 and 150 ms.

[Next 15 Image](https://nextjs.org/docs/15/app/api-reference/components/image) · [Tailwind Next setup](https://tailwindcss.com/docs/installation/framework-guides/nextjs)

## Pinned implementation references · 2026-12-22

- [shadcn-ui/ui / button.tsx](https://github.com/shadcn-ui/ui/blob/b37b8de86abf8da35698ac8a0249118959330ed6/apps/v4/registry/new-york-v4/ui/button.tsx) — shared button variants, focus and disabled handling.
- [tailwindlabs/tailwindcss / theme.css](https://github.com/tailwindlabs/tailwindcss/blob/4a74dde2ee972de7f58548ac6f8b626ffc19f002/packages/tailwindcss/theme.css) — responsive breakpoint and container scales.
- [vercel/next.js / image.mdx](https://github.com/vercel/next.js/blob/022384a2ce6760318a1c6ec989c0fceb3cc5feb0/docs/01-app/03-api-reference/02-components/image.mdx) — responsive image sizing and positioned fill parent.
- [vercel/next.js / font-data.json](https://github.com/vercel/next.js/blob/022384a2ce6760318a1c6ec989c0fceb3cc5feb0/packages/font/src/google/font-data.json) — variable font family names, Latin subsets and weights.
