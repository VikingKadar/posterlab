"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import { formatUsd, getFrame, quoteOrder } from "@/lib/product";
import type { PublicPreview } from "@/lib/types";

export function SuccessView({ sessionId }: { sessionId: string }) {
  return <SessionReceipt key={sessionId} sessionId={sessionId} />;
}

type Receipt = Partial<PublicPreview> & { paid: boolean; needsReview: boolean; canCancel: boolean; cancellationPending?: boolean; testTotalCents?: number };

function SessionReceipt({ sessionId }: { sessionId: string }) {
  const [order, setOrder] = useState<Receipt | null>(null);
  const [missing, setMissing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  async function cancelOrder() {
    setCancelling(true);
    setCancelError(null);
    try {
      const response = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const payload = (await response.json()) as { cancelled?: boolean; error?: string };
      if (!response.ok || !payload.cancelled) {
        throw new Error(payload.error || "Could not cancel the order.");
      }
      setOrder((current) => (current ? { ...current, fulfillmentStatus: "cancelled", canCancel: false } : current));
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "Could not cancel the order.");
    } finally {
      setCancelling(false);
    }
  }

  useEffect(() => {
    if (!sessionId || order?.needsReview) return;
    const needsFile = order?.orderSelection?.digitalBump || order?.orderSelection?.digitalOnly;
    const filesReady = order?.giftRevealReady && (!needsFile || order.digitalFileReady);
    if (order?.fulfillmentStatus === "ordered" && filesReady) return;
    if (order?.fulfillmentStatus === "failed" || order?.fulfillmentStatus === "cancelled") return;
    let stopped = false;
    async function load() {
      try {
        const response = await fetch(`/api/orders?session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        if (stopped) return;
        if (response.status === 404) {
          setMissing(true);
          return;
        }
        if (!response.ok) return;
        const payload = (await response.json()) as Receipt;
        if (stopped) return;
        setOrder((current) => current?.fulfillmentStatus === "cancelled" ? current : payload);
        setMissing(false);
      } catch {
        // Keep polling; a transient network error should not blank the confirmation.
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 2000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [sessionId, order?.needsReview, order?.fulfillmentStatus, order?.giftRevealReady, order?.digitalFileReady, order?.orderSelection?.digitalBump, order?.orderSelection?.digitalOnly]);

  const paid = Boolean(order?.paid);
  const quote = order?.orderSelection ? quoteOrder(order.orderSelection, order.styleName) : null;
  const frameName = order?.orderSelection && !order.orderSelection.digitalOnly ? getFrame(order.orderSelection.frame).name : null;
  const isMock = order?.checkoutMode === "mock";
  const test = copy.create.checkout.test;
  const totalCents = isMock ? order?.testTotalCents : quote?.amountCents;
  const digitalOnly = Boolean(order?.orderSelection?.digitalOnly);


  if (order?.needsReview || order?.fulfillmentStatus === "cancelled") {
    return (
      <div className="mx-auto max-w-3xl px-5 py-10" role="status">
        <h1 className="font-serif text-h1 text-balance">{order.cancellationPending ? "Cancellation under review" : order.needsReview ? "Payment under review" : "Order canceled"}</h1>
        <p className="mt-2 text-umber">
          {order.cancellationPending
            ? "Printing is on hold while we verify your cancellation. Please contact us before placing another order."
            : order.needsReview
              ? "We received your payment and need to review it before confirming this order. Please don’t pay again."
              : isMock ? "This was a test order. No card was charged." : "We’ve canceled this order. Contact us if you have questions about your refund."}
        </p>
        <Link className="mt-5 inline-flex min-h-11 items-center underline" href="/contact">Contact us</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="font-serif text-h1 text-balance">{paid ? (isMock ? test.receipt : "Order confirmed") : "Confirming your order…"}</h1>
      {!sessionId ? <p className="mt-2 text-umber">This page needs a checkout session.</p> : null}
      {missing && !order ? (
        <p className="mt-2 text-umber">
          We&apos;re waiting for payment confirmation. If you&apos;ve paid, please don&apos;t pay again.
        </p>
      ) : null}
      {order && paid ? (
        <p className="mt-2 text-umber">
          {isMock
            ? test.receipt_help
            : digitalOnly
              ? "Your purchase is a digital download. Nothing will ship."
              : "Your framed portrait order has been received."}
        </p>
      ) : null}

      {order && paid ? (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className="min-w-0 rounded-ui border border-rule bg-white p-5">
            <h2 className="font-serif text-[24px]">{order.styleName}</h2>
            <dl className="mt-3 border-t border-rule [&_dd]:min-w-0 [&_dd]:text-right">
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Portrait</dt>
                <dd>{order.orderSelection?.digitalOnly ? "Digital portrait file" : order.orderSelection?.pack === "two_pack" ? '2-Pack · Two 12×16" framed portraits' : '12×16" framed portrait'}</dd>
              </div>
              {frameName ? (
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Frame</dt>
                <dd>{frameName}</dd>
              </div>
              ) : null}
              {order.expectedDelivery && !isMock ? (
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Delivery</dt>
                <dd>{order.expectedDelivery}</dd>
              </div>
              ) : null}
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Digital file</dt>
                <dd>{digitalOnly || order.orderSelection?.digitalBump ? "Included" : "Not included"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">{isMock ? test.total : "Total"}</dt>
                <dd>{totalCents === undefined ? "—" : formatUsd(totalCents)}</dd>
              </div>
              <div className="grid gap-1 border-b border-rule py-2 text-small">
                <dt className="text-umber">Order number</dt>
                <dd className="break-all font-mono text-[13px]"><bdi>pl{order.id}</bdi></dd>
              </div>
            </dl>
            {order.fulfillmentStatus === "failed" ? (
              <p className="mt-3 rounded-ui bg-white p-3 text-error" role="alert">
                {order.fulfillmentError || "We could not finish preparing the order yet."}
              </p>
            ) : null}
            {order.canCancel && (
              <button
                className="mt-4 inline-flex min-h-11 items-center rounded-ui border border-ink px-4 text-small font-medium text-ink disabled:opacity-60"
                type="button"
                onClick={cancelOrder}
                disabled={cancelling}
              >
                {cancelling ? "Canceling…" : "Cancel order (within 1 hour)"}
              </button>
            )}
            {cancelError ? (
              <p className="mt-2 text-small text-error" role="alert">
                {cancelError}
              </p>
            ) : null}
          </section>

          <section className="rounded-ui bg-burgundy p-5 text-paper">
            <h2 className="font-serif text-[24px]">{order.giftRevealReady ? "Your Gift Reveal is ready" : "Your printable Gift Reveal"}</h2>
            <p className="mt-2 text-small opacity-80">
              {isMock ? test.card : digitalOnly
                ? "Print and fold the card to give with your digital portrait."
                : "Print it, fold it, put it in an envelope. It's how they find out — even before the box shows up."}
            </p>
            {order.giftRevealReady ? (
              <a
                className="mt-4 inline-flex min-h-12 items-center rounded-ui bg-white px-5 font-semibold text-ink"
                href={`/api/orders/gift-reveal?session_id=${encodeURIComponent(sessionId)}`}
                target="_blank"
                rel="noreferrer"
              >
                Download Gift Reveal (PDF)
              </a>
            ) : (
              <p className="mt-4 text-small opacity-80">Preparing your printable Gift Reveal…</p>
            )}
            {order.orderSelection?.digitalBump || order.orderSelection?.digitalOnly ? (
              order.digitalFileReady ? (
                <a className="mt-2 inline-flex min-h-12 items-center rounded-ui border border-white px-5 font-semibold text-white" href={`/api/orders/digital?session_id=${encodeURIComponent(sessionId)}`}>
                  Download Your Digital File
                </a>
              ) : (
                <p className="mt-2 text-small opacity-80">Preparing your high-resolution digital file…</p>
              )
            ) : null}
            <p className="mt-4 text-small opacity-80">Keep this page private. Have your order number handy if you contact us.</p>
          </section>
        </div>
      ) : null}

      {order && !paid ? <p className="mt-4 text-umber">We&apos;re confirming your payment with Stripe. This page updates automatically.</p> : null}

      <div className="mt-8">
        <Link className="inline-flex min-h-11 items-center rounded-ui border border-ink px-4 font-medium text-ink" href="/">
          Back to Posterlab
        </Link>
      </div>
    </div>
  );
}
