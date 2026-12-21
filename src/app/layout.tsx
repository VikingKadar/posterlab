import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Inter } from "next/font/google";
import { Analytics } from "@/components/analytics";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TestBanner } from "@/components/test-banner";
import { copy } from "@/lib/copy";
import { allowIndexing, integrationStatus } from "@/lib/env";
import "./globals.css";

export const dynamic = "force-dynamic";

const display = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  display: "swap",
});

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Posterlab — Their favorite face, framed for Valentine's.",
    template: "%s · Posterlab",
  },
  description: copy.hero.subhead,
  robots: allowIndexing() ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FAF9F6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className={`${display.variable} ${sans.variable}`}>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <Analytics metaPixelId={process.env.NEXT_PUBLIC_META_PIXEL_ID ?? ""} />
        <TestBanner status={integrationStatus()} />
        <SiteHeader />
        <div id="content">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
