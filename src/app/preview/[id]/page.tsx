import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PreviewView } from "@/app/preview/[id]/preview-view";
import { findOffer, previewSelection } from "@/lib/catalog";
import { copy } from "@/lib/copy";
import { isJobId } from "@/lib/ids";
import { remainingPreviews } from "@/lib/preview-availability";
import { publicOrigin } from "@/lib/env";
import { flowsEnabled } from "@/lib/flows-mode";
import { toPublicPreview } from "@/lib/jobs";
import { previewForPage } from "@/lib/preview-access";
import { getImageProvider } from "@/lib/providers";
import { buildRecoveryUrl, verifyRecoveryToken } from "@/lib/recovery-link";

export const metadata: Metadata = { title: "Your preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ r?: string; offer?: string }>;
}) {
  const { id } = await params;
  const { r, offer } = await searchParams;
  if (!isJobId(id)) notFound();
  const job = await previewForPage(id);
  if (!job) return <Unavailable message={copy.create.loading.missing} />;
  if (r !== undefined && (typeof r !== "string" || !verifyRecoveryToken(id, r))) {
    return <Unavailable message={copy.create.loading.invalid} />;
  }
  const initial = toPublicPreview(job);
  const product = findOffer(offer);
  const recoveryUrl = initial.paid ? "" : buildRecoveryUrl(id, publicOrigin(), { expiresAt: initial.deleteAfter });
  const stripe = (!initial.checkoutMode || initial.checkoutMode === "stripe") && /^sk_(live|test)_/.test(process.env.STRIPE_SECRET_KEY ?? "");
  return (
    <main>
      <PreviewView key={id} initial={initial} recoveryUrl={recoveryUrl} stripe={stripe}
        localPreview={(job.provider ?? getImageProvider().name) === "mock"}
        showCollections={flowsEnabled()}
        selection={initial.orderSelection ?? previewSelection(product)}
        offerSlug={product?.slug} remaining={await remainingPreviews()} />
    </main>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <h1 className="font-serif text-h1">{message}</h1>
      <p className="mt-3 text-umber">For privacy, open your preview in the same browser on the device you used to upload your photo. If you cleared your cookies or the preview expired, choose a photo to start again.</p>
      <Link href="/create" className="mt-4 inline-flex min-h-11 items-center underline">{copy.create.loading.another}</Link>
    </main>
  );
}
