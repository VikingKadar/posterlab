import type { Metadata } from "next";
import { findOffer } from "@/lib/catalog";
import { CreateForm } from "@/app/create/create-form";
import { DeliveryNote } from "@/components/delivery-note";
import { copy } from "@/lib/copy";
import { MAX_UPLOAD_MB } from "@/lib/uploads";
import { formatUsd } from "@/lib/product";
import { remainingPreviews } from "@/lib/preview-availability";
import { isStyleId, publicStyles } from "@/lib/styles";
import { CollectionPage } from "@/components/storefront/collection-page";
import { flowsEnabled } from "@/lib/flows-mode";
import { getCollectionForStyle } from "@/lib/collections";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ style?: string | string[]; offer?: string; angle?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const style = Array.isArray(params.style) ? params.style[0] : params.style;
  if (flowsEnabled()) return {title: getCollectionForStyle(style ?? "").name, robots: { index: false, follow: false }};
  // Style-deep links are entry points for ads, not canonical indexable pages.
  if (style || params.offer) {
    return { title: "Preview Your Pet Free", robots: { index: false, follow: true }, alternates: { canonical: "/create" } };
  }
  return { title: "Preview Your Pet Free", alternates: { canonical: "/create" } };
}

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ style?: string | string[]; offer?: string; angle?: string }>;
}) {
  const params = await searchParams;
  const rawStyle = Array.isArray(params.style) ? params.style[0] : params.style;
  const initialStyleId = isStyleId(rawStyle) ? rawStyle : "royal";
  const styles = publicStyles();

  const offer = findOffer(params.offer);
  if (flowsEnabled()) return <CollectionPage styleId={initialStyleId} offerSlug={offer?.slug}/>;
  const previewsLeft = await remainingPreviews();

  return (
    <main className="mx-auto max-w-2xl px-5 pt-3 pb-10 md:pt-10">
      <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">{copy.create.headline}</h1>
      <p className="mt-1 text-small text-umber md:text-body">{copy.create.subhead}</p>
      <p className="mt-1 text-small font-semibold tabular-nums">
        {offer ? offer.shortName + " · " + formatUsd(offer.price) + " · Free US shipping" : copy.create.upload.price_anchor}
      </p>
      <DeliveryNote className="mt-2" />
      <CreateForm
        key={initialStyleId + ":" + offer?.slug}
        offerSlug={offer?.slug}
        styles={styles}
        initialStyleId={initialStyleId}
        previewsLeft={previewsLeft}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        maxUploadMb={MAX_UPLOAD_MB}
      />
    </main>
  );
}
