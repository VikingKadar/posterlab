import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCheckout } from "@/app/checkout/mock/mock-checkout";
import { testShipping } from "@/app/checkout/mock/test-shipping";
import { flowsEnabled } from "@/lib/flows-mode";
import { DeliveryNote } from "@/components/delivery-note";
import { copy } from "@/lib/copy";
import { previewForPage } from "@/lib/preview-access";
import { formatUsd, getFrame } from "@/lib/product";
import { getStyle } from "@/lib/styles";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  if (process.env.STRIPE_SECRET_KEY) notFound();
  const job = await previewForPage(preview);
  if (!job || job.status !== "ready" || job.checkout?.mode !== "mock" || !job.checkout.selection) notFound();
  const style = getStyle(job.styleId);
  const selection = job.checkout.selection;
  const frame = getFrame(selection.frame);
  const localTest = flowsEnabled();
  return (
    <main className="mx-auto max-w-3xl px-5 py-4 sm:py-10">
      <h1 className="font-serif text-h1 text-balance">{copy.create.checkout.title}</h1>
      <p className="mt-2 text-umber">
        {style?.name ?? "Portrait"} · {selection.digitalOnly ? "Digital portrait file" : (
          <>{copy.create.checkout.options[selection.pack].title} · 12×16″ · {frame.name}</>
        )}
        {selection.digitalBump ? " · Digital file included" : ""}
      </p>
      <div className="mt-3 rounded-ui border border-rule bg-white p-3 sm:p-4">
        <p className="font-semibold">{localTest ? "Test details" : "Order summary"}</p>
        {localTest ? (
          <div className="mt-2 text-small text-umber">
            {selection.digitalOnly ? <p>Digital file only</p> : (
              <p>Sample address · {testShipping.street1}, {testShipping.city}, {testShipping.state} {testShipping.zipcode}</p>
            )}
            <p>Test email · {testShipping.email}</p>
          </div>
        ) : selection.digitalOnly ? (
          <p className="mt-1 text-small text-umber">Download only. This test still requires a US address. Nothing will ship.</p>
        ) : (
          <>
            <p className="mt-1 text-small text-umber">
              {copy.create.checkout.summary.shipping_label}: {copy.create.checkout.summary.shipping_value}
            </p>
            <p className="text-small text-umber">{copy.create.checkout.ship_to_note}</p>
          </>
        )}
        <p className="mt-3 font-serif text-price tabular-nums">{formatUsd(job.checkout.amountCents)}</p>
        {!localTest && !selection.digitalOnly && <DeliveryNote className="mt-3" />}
      </div>
      <div className="mt-3">
        <MockCheckout key={job.checkout.eventId} version={job.checkout.eventId} previewId={job.id}
          amountCents={job.checkout.amountCents} digitalOnly={selection.digitalOnly} localTest={localTest} />
      </div>
    </main>
  );
}
