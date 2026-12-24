import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCheckout } from "@/app/checkout/mock/mock-checkout";
import { DeliveryNote } from "@/components/delivery-note";
import { copy } from "@/lib/copy";
import { isJobId } from "@/lib/ids";
import { readJob } from "@/lib/jobs";
import { formatUsd, getFrame } from "@/lib/product";
import { getStyle } from "@/lib/styles";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  if (!preview || !isJobId(preview)) notFound();
  const job = await readJob(preview);
  if (!job || job.status !== "ready" || !job.checkout?.selection) notFound();
  const style = getStyle(job.styleId);
  const selection = job.checkout.selection;
  const frame = getFrame(selection.frame);
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="font-serif text-h1 text-balance">{copy.create.checkout.title}</h1>
      <p className="mt-2 text-umber">
        {selection.pack === "two_pack" ? copy.create.checkout.options.two_pack.title : style?.name} · {frame.name}
        {selection.digitalBump ? ` · ${copy.create.checkout.bump_digital.label}` : ""}
      </p>
      <div className="mt-5 rounded-ui border border-rule bg-white p-4">
        <p className="font-semibold">{copy.create.checkout.title}</p>
        <p className="mt-1 text-small text-umber">
          {copy.create.checkout.summary.shipping_label}: {copy.create.checkout.summary.shipping_value}
        </p>
        <p className="text-small text-umber">{copy.create.checkout.ship_to_note}</p>
        <p className="mt-3 font-serif text-price tabular-nums">{formatUsd(job.checkout.amountCents)}</p>
        <DeliveryNote className="mt-3" />
      </div>
      <div className="mt-6">
        <MockCheckout previewId={preview} amountCents={job.checkout.amountCents} />
      </div>
    </main>
  );
}
