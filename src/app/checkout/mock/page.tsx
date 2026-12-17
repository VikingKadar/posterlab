import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCheckout } from "@/app/checkout/mock/mock-checkout";
import { isJobId } from "@/lib/ids";
import { readJob } from "@/lib/jobs";

export const metadata: Metadata = { title: "Simulated checkout" };
export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const { preview } = await searchParams;
  if (!preview || !isJobId(preview)) notFound();
  const job = await readJob(preview);
  if (!job || job.status !== "ready") notFound();
  return (
    <main className="page">
      <div className="wrap split">
        <div>
          <p className="eyebrow">Checkout</p>
          <h1>Framed 12×16, $89.</h1>
          <p className="lede">
            US shipping is included. Sales tax is not calculated in this foundation build.
          </p>
        </div>
        <MockCheckout previewId={preview} />
      </div>
    </main>
  );
}
