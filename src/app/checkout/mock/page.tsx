import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCheckout } from "@/app/checkout/mock/mock-checkout";
import { testShipping } from "@/app/checkout/mock/test-shipping";
import { flowsEnabled } from "@/lib/flows-mode";
import { mockCheckoutEnabled } from "@/lib/mock-checkout";
import { copy } from "@/lib/copy";
import { previewForPage } from "@/lib/preview-access";
import { formatUsd, getFrame, quoteOrder } from "@/lib/product";
import { getStyle } from "@/lib/styles";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  if (!mockCheckoutEnabled()) notFound();
  const job = await previewForPage(preview);
  if (!job || job.status !== "ready" || job.checkout?.mode !== "mock" || !job.checkout.selection) notFound();
  const style = getStyle(job.styleId);
  const selection = job.checkout.selection;
  const frame = getFrame(selection.frame);
  const localTest = flowsEnabled();
  const test = copy.create.checkout.test;
  const quote = quoteOrder(selection);
  const labels = { framed: test.frame, two_pack: test.frames, digital: test.file_line };
  if (quote.amountCents !== job.checkout.amountCents || !job.checkout.eventId) {
    return <main className="mx-auto max-w-3xl px-5 py-5">
      <h1 className="font-serif text-h1">Review your selections</h1>
      <p className="mt-2">This test checkout is out of date. Open the preview to check the latest price.</p>
      <a className="mt-3 inline-flex min-h-12 items-center underline" href={`/preview/${job.id}`}>Back to preview</a>
    </main>;
  }
  return (
    <main className="mx-auto max-w-3xl px-5 py-4 sm:py-10">
      <h1 className="font-serif text-h1 text-balance">{localTest ? test.title : copy.create.checkout.title}</h1>
      <p className="mt-2 text-umber">
        {style?.name ?? "Portrait"} · {selection.digitalOnly ? "Digital portrait file" : (
          <>{!localTest && copy.create.checkout.options[selection.pack].title + " · "}12×16″ · {frame.name}</>
        )}
        {selection.digitalBump && !localTest ? " · Digital file included" : ""}
      </p>
      <div className="mt-3 rounded-ui border border-rule bg-white p-3 sm:p-4">
        {localTest ? (
          <>
            <dl aria-label="Order summary" className="space-y-2 text-small tabular-nums">
              {quote.lines.map(line => (
                <div key={line.id} className="flex justify-between gap-3">
                  <dt>{labels[line.id]}</dt>
                  <dd>{formatUsd(line.unitAmountCents * line.quantity)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-rule pt-2 font-semibold">
                <dt>{test.total}</dt>
                <dd className="font-serif text-price">{formatUsd(job.checkout.amountCents)}</dd>
              </div>
            </dl>
            {!selection.digitalOnly && <p className="mt-1 text-small text-umber">{test.charges}</p>}
          </>
        ) : (
          <>
            <p className="font-semibold">Order summary</p>
            <p className="mt-1 text-small text-umber">{selection.digitalOnly
              ? "Download only. This test still requires a US address. Nothing will ship."
              : test.charges}</p>
            <p className="mt-3 font-serif text-price tabular-nums">{formatUsd(job.checkout.amountCents)}</p>
          </>
        )}
      </div>
      <div className="mt-3">
        <MockCheckout key={job.checkout.eventId} version={job.checkout.eventId} previewId={job.id}
          amountCents={job.checkout.amountCents} digitalOnly={selection.digitalOnly} localTest={localTest} />
      </div>
      {localTest && <details className="mt-3 border-t border-rule text-small text-umber">
        <summary className="min-h-12 cursor-pointer py-3">{test.details}</summary>
        {!selection.digitalOnly &&
          <p>Sample address · {testShipping.street1}, {testShipping.city}, {testShipping.state} {testShipping.zipcode}</p>}
        <p>Test email · {testShipping.email}</p>
      </details>}
    </main>
  );
}
