import { offers, type PortraitOffer } from "@/lib/catalog";
import { publicStorefront } from "@/lib/storefront";
import { SUPPORT_EMAIL } from "@/lib/site-config";
import type { Metadata } from "next";
import siteCopy from "../../content/site-copy.json";

export type LandingContent = {
  path: string;
  meta_title: string;
  meta_description: string;
  h1: string;
  subhead: string;
  cta: string;
  price_anchor?: string;
  intro?: string;
  examples_title?: string;
  examples?: { caption: string }[];
  blocks?: { title: string; body: string }[];
  photo_guide?: {
    title: string;
    steps: { title: string; body: string }[];
    coat_tips_title: string;
    coat_tips: { coat: string; tip: string }[];
  };
  faq?: { q: string; a: string }[];
  internal_links?: { anchor: string; href: string }[];
  breadcrumb?: string[];
  cross_link?: { text: string; anchor: string; href: string };
};

const PAGE_KEYS = {
  "the-gallery": "style_gallery",
  "the-scandinavian": "style_scandinavian",
  "the-royal": "style_royal",
  "custom-dog-portrait": "custom_dog_portrait",
  "custom-cat-portrait": "custom_cat_portrait",
} as const;

export type LandingSlug = keyof typeof PAGE_KEYS;

const pages = (siteCopy.pages ?? {}) as unknown as Record<string, LandingContent>;

export function landingContent(slug: LandingSlug): LandingContent {
  const key = PAGE_KEYS[slug];
  const page = pages[key];
  if (!page) throw new Error(`Missing landing content for ${key}`);
  return page;
}

export function landingStyleId(slug: LandingSlug): string | undefined {
  if (slug === "the-gallery") return "gallery";
  if (slug === "the-scandinavian") return "scandinavian";
  if (slug === "the-royal") return "royal";
  return undefined;
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://posterlab.ai").replace(/\/$/, "");
}

export function landingMetadata(content: LandingContent): Metadata {
  return {
    title: content.meta_title,
    description: content.meta_description,
    alternates: { canonical: content.path },
    openGraph: {
      title: content.meta_title,
      description: content.meta_description,
      url: content.path,
    },
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Posterlab",
    legalName: "PosterLab AB",
    url: siteUrl(),
    email: SUPPORT_EMAIL,
    contactPoint: {
      "@type": "ContactPoint",
      email: SUPPORT_EMAIL,
      contactType: "customer support",
    },
  };
}

export function productJsonLd(description?: string, selected?: PortraitOffer) {
  const base = siteUrl();
  const available = publicStorefront();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: selected?.name ?? 'Custom Framed 12×16" Pet Portrait',
    ...(selected && { sku: selected.sku, url: base + selected.path }),
    description: selected?.description ?? description ?? "A framed portrait of your dog or cat, created with AI from your photo.",
    image: base + (selected ?? offers[0]).image,
    brand: { "@type": "Brand", name: "Posterlab" },
    size: "12×16 inches",
    countryOfOrigin: "US",
    offers: (selected ? [selected] : offers).map((item) => ({
      "@type": "Offer",
      name: item.name,
      sku: item.sku,
      priceCurrency: "USD",
      price: String(item.price / 100),
      availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: base + item.path,
      image: base + item.image,
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: "0", currency: "USD" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "US" },
      },
    })),
  };
}

export function breadcrumbJsonLd(items: { name: string; path?: string }[]) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => {
      const entry: Record<string, unknown> = { "@type": "ListItem", position: index + 1, name: item.name };
      if (item.path) entry.item = `${base}${item.path}`;
      return entry;
    }),
  };
}

export function faqJsonLd(entries: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.q,
      acceptedAnswer: { "@type": "Answer", text: entry.a },
    })),
  };
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
