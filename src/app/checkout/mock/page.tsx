import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCheckout } from "@/app/checkout/mock/mock-checkout";
import { copy, fillCopy } from "@/lib/copy";
import { isJobId } from "@/lib/ids";
import { readJob } from "@/lib/jobs";
import { formatUsd, getFrame } from "@/lib/product";
import { getStyle } from "@/lib/styles";

export const metadata: Metadata = { title: "Your order" };
export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const { preview } = await searchParams;
  if (!preview || !isJobId(preview)) notFound();
  const job = await readJob(preview);
  if (!job || job.status !== "ready" || !job.checkout?.selection) notFound();
  const style = getStyle(job.styleId);
  const selection = job.checkout.selection;
  const frame = getFrame(selection.frame);
  return (
    <main className="page checkout-page">
      <div className="wrap checkout-grid">
        <div>
          <p className="eyebrow">Test mode · No card charged</p>
          <h1>{copy.checkout.title}</h1>
          <p className="lede">
            {fillCopy(copy.checkout.line_item, { STYLE_NAME: style?.name ?? "Portrait" })}
          </p>
          <div className="checkout-order-card">
            <p>
              <strong>{copy.checkout.title}</strong>
            </p>
            <p>
              {selection.pack === "two_pack" ? copy.checkout.bumps.two_pack.title : style?.name} · {frame.name}
            </p>
            {selection.digitalBump ? <p>{copy.checkout.bumps.digital_file.title}</p> : null}
            <hr />
            <p>
              <strong>{fillCopy(copy.checkout.pay_button, { TOTAL: formatUsd(job.checkout.amountCents) })}</strong>
            </p>
            <p>
              {copy.checkout.shipping_label}: {copy.checkout.shipping_value}
            </p>
            <p>{copy.checkout.ship_to_note}</p>
          </div>
        </div>
        <MockCheckout
          previewId={preview}
          amountCents={job.checkout.amountCents}
          payLabel={fillCopy(copy.checkout.pay_button, { TOTAL: formatUsd(job.checkout.amountCents) })}
        />
      </div>
    </main>
  );
}
