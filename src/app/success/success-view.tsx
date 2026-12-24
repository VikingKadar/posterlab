"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { copy } from "@/lib/copy";
import { formatUsd, getFrame, quoteOrder } from "@/lib/product";
import { fireMetaPixelForEvent } from "@/lib/tracking-client";
import type { PublicPreview } from "@/lib/types";

export function SuccessView({ sessionId }: { sessionId: string }) {
  const [order, setOrder] = useState<PublicPreview | null>(null);
  const [missing, setMissing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const purchaseFired = useRef(false);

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
      setOrder((current) => (current ? { ...current, fulfillmentStatus: "cancelled" } : current));
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "Could not cancel the order.");
    } finally {
      setCancelling(false);
    }
  }

  useEffect(() => {
    if (!sessionId) return;
    const filesReady = order?.giftRevealReady && (!order.orderSelection?.digitalBump || order.digitalFileReady);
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
        const payload = (await response.json()) as PublicPreview;
        setOrder(payload);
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
  }, [sessionId, order?.fulfillmentStatus, order?.giftRevealReady, order?.digitalFileReady, order?.orderSelection?.digitalBump]);

  const paid = Boolean(order?.paid);
  const quote = order?.orderSelection ? quoteOrder(order.orderSelection, order.styleName) : null;
  const frameName = order?.orderSelection && !order.orderSelection.digitalOnly ? getFrame(order.orderSelection.frame).name : null;
  const isMock = order?.checkoutMode === "mock";

  useEffect(() => {
    if (!order?.paid || !order.purchaseEventId || purchaseFired.current) return;
    purchaseFired.current = true;
    const value = quote?.valueDollars ?? 0;
    fireMetaPixelForEvent("order_completed", order.purchaseEventId, {
      value,
      currency: "USD",
      order_id: `pl${order.id}`,
      content_type: "product",
    });
  }, [order, quote?.valueDollars]);

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="font-serif text-h1 text-balance">{paid ? "Order confirmed. It's being made." : "Confirming your order…"}</h1>
      {!sessionId ? <p className="mt-2 text-umber">This page needs a checkout session.</p> : null}
      {missing && !order ? (
        <p className="mt-2 text-umber">
          This checkout is not on file yet. If you paid with Stripe, the webhook confirms the payment first.
        </p>
      ) : null}
      {order && paid ? (
        <p className="mt-2 text-umber">
          {isMock
            ? "No card was charged. This was a local test checkout and the printer order is a mock."
            : "Your portrait is in production. Printed & framed in the USA."}
        </p>
      ) : null}

      {order && paid ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <section className="rounded-ui border border-rule bg-white p-5">
            <h2 className="font-serif text-[24px]">{order.styleName}</h2>
            <dl className="mt-3 border-t border-rule">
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
              {order.expectedDelivery ? (
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Delivery</dt>
                <dd>{order.expectedDelivery}</dd>
              </div>
              ) : null}
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Digital file</dt>
                <dd>{order.orderSelection?.digitalBump ? "Included" : "Not included"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Total</dt>
                <dd>{quote ? formatUsd(quote.amountCents) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
                <dt className="text-umber">Order</dt>
                <dd>pl{order.id}</dd>
              </div>
            </dl>
            {order.fulfillmentStatus === "failed" ? (
              <p className="mt-3 rounded-ui bg-white p-3 text-error" role="alert">
                {order.fulfillmentError || "We could not finish preparing the order yet."}
              </p>
            ) : null}
            <p className="mt-3 text-small text-umber">
              {order.checkoutSessionId ? `Checkout ref ${order.checkoutSessionId}` : ""}
            </p>

            {order.fulfillmentStatus === "cancelled" ? (
              <p className="mt-4 rounded-ui bg-linen p-3 text-small text-ink" role="status">
                Order cancelled &amp; refunded.
              </p>
            ) : order.artelo || order.orderSelection?.digitalOnly ? null : (
              <button
                className="mt-4 inline-flex min-h-11 items-center rounded-ui border border-ink px-4 text-small font-medium text-ink disabled:opacity-60"
                type="button"
                onClick={cancelOrder}
                disabled={cancelling}
              >
                {cancelling ? "Cancelling…" : "Cancel order (within 1 hour)"}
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
              Print it, fold it, put it in an envelope. It&apos;s how they find out — even before the box shows up.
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
            <p className="mt-4 text-small opacity-70">
              {copy.quality.facts[3]} We keep your photo for 30 days after delivery, then delete it.
            </p>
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
