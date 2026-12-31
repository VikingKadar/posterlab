import type { Metadata, Viewport } from "next";
import { CutoffBanner } from "@/components/cutoff-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TestBanner } from "@/components/test-banner";
import { allowIndexing, integrationStatus } from "@/lib/env";
import { instrumentSans, newsreader } from "@/lib/fonts";
import { copy } from "@/lib/copy";
import { siteUrl } from "@/lib/seo";
import { studioEnabled } from "@/lib/studio-mode";
import { flowsEnabled } from "@/lib/flows-mode";
import { CollectionShell } from "@/components/storefront/shell";
import { ShopOnly } from "@/components/storefront/shop-only";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Posterlab — Their favorite face, framed for Valentine's.",
    template: "%s · Posterlab",
  },
  description: copy.hero.subhead,
  openGraph: {
    title: "Posterlab — Their favorite face, framed for Valentine's.",
    description: copy.hero.subhead,
    url: "/",
    siteName: "Posterlab",
    images: [{ url: "/images/sample-royal.webp", alt: "Sample portrait in The Royal style" }],
    locale: "en_US",
    type: "website",
  },
  robots: allowIndexing() ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FAF9F6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-US" className={`${newsreader.variable} ${instrumentSans.variable}`}>
      <body className="min-h-svh bg-paper font-sans text-body text-ink antialiased">
        <a className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-ink focus:px-4 focus:py-2 focus:text-paper" href="#content">
          Skip to content
        </a>
        {studioEnabled() ? <div id="content">{children}</div> : flowsEnabled() ? <CollectionShell>{children}</CollectionShell> : <>
        <TestBanner status={integrationStatus()} />
        <ShopOnly offer><CutoffBanner /></ShopOnly>
        <ShopOnly><SiteHeader /></ShopOnly>
        <div id="content">{children}</div>
        <ShopOnly><SiteFooter /></ShopOnly>
        </>}
      </body>
    </html>
  );
}
