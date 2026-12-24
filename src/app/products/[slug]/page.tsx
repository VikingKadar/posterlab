import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeliveryNote } from "@/components/delivery-note";
import { FunnelLink } from "@/components/funnel-link";
import { PackageLinks } from "@/components/package-links";
import { findOffer } from "@/lib/catalog";
import { copy } from "@/lib/copy";
import { formatUsd } from "@/lib/product";
import { JsonLd, productJsonLd } from "@/lib/seo";
import { publicStorefront } from "@/lib/storefront";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const offer = findOffer((await params).slug);
  if (!offer) notFound();
  return {
    title: offer.name + " · " + formatUsd(offer.price),
    description: offer.description,
    alternates: { canonical: offer.path },
    openGraph: { images: [offer.image] },
  };
}

export default async function PortraitProduct({ params }: Props) {
  const offer = findOffer((await params).slug);
  if (!offer) notFound();
  return (
    <main className="mx-auto max-w-6xl px-5 pt-3 pb-12 md:px-10 md:pt-12">
      <JsonLd data={productJsonLd(undefined, offer)} />
      <div className="grid items-center gap-3 md:grid-cols-2 md:gap-10">
        <figure>
          <Image
            src={offer.image} width={1600} height={1600} priority
            alt={offer.name + ", golden retriever sample in Black"}
            sizes="(min-width: 768px) 500px, 220px"
            className="mx-auto w-[min(100%,29svh)] md:w-full"
          />
          <figcaption className="mt-1 text-center text-small text-umber">Example portrait · {copy.catalog.caption}</figcaption>
        </figure>
        <section>
          <h1 className="font-serif text-[2rem] leading-[1.05] text-balance lg:text-h1-lg">{offer.name}</h1>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <strong className="font-serif text-price font-medium tabular-nums">{formatUsd(offer.price)}</strong>
            <span className="text-small">{copy.catalog.shipping}</span>
          </p>
          <p className="mt-1 text-small text-umber">{offer.description}</p>
          {offer.digital && <p className="mt-1 text-small">{copy.catalog.opt_in}</p>}
          <FunnelLink href={"/create?offer=" + offer.slug + "&style=royal"} aria-describedby="product-ai"
            className="mt-3 flex min-h-12 items-center justify-center rounded-ui bg-ink px-3 text-center font-semibold text-paper hover:bg-ink-hover">
            {copy.catalog.action}
          </FunnelLink>
          <DeliveryNote className="mt-3" />
          <p id="product-ai" className="mt-1 text-small text-umber">{copy.hero.cta_microcopy}</p>
          <p className="mt-4 text-small font-semibold">{publicStorefront() ? copy.catalog.available : copy.catalog.hold}</p>
          <p className="mt-3 text-small text-umber">{copy.catalog.customize}</p>
          <p className="mt-3 text-small text-umber">{copy.create.checkout.gift_body}</p>
          <Link className="inline-flex min-h-11 items-center text-small underline" href="/shipping-returns">{copy.catalog.policy}</Link>
        </section>
      </div>
      <PackageLinks selected={offer.slug} />
    </main>
  );
}
