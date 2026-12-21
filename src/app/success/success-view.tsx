"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import { formatUsd, getFrame, quoteOrder } from "@/lib/product";
import type { PublicPreview } from "@/lib/types";

export function SuccessView({ sessionId }: { sessionId: string }) {
  const [order, setOrder] = useState<PublicPreview | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    if (order?.fulfillmentStatus === "ordered" || order?.fulfillmentStatus === "failed") return;
    let stopped = false;
    async function load() {
      try {
        const response = await fetch(`/api/orders?session_id=${encodeURIComponent(sessionId)}`, {
          cache: "no-store",
        });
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
  }, [sessionId, order?.fulfillmentStatus]);

  const paid = Boolean(order?.paid);
  const quote = order?.orderSelection ? quoteOrder(order.orderSelection, order.styleName) : null;
  const frameName = order?.orderSelection ? getFrame(order.orderSelection.frame).name : null;
  const isMock = order?.checkoutMode === "mock";

  return (
    <div className="success-page">
      <div className="success-head">
        <p className="eyebrow">{paid ? "Order confirmed" : "Order"}</p>
        <h1>{paid ? "Order confirmed. It's being made." : "Confirming your order…"}</h1>
        {!sessionId ? <p className="lede">This page needs a checkout session.</p> : null}
        {missing && !order ? (
          <p className="lede">
            This checkout is not on file yet. If you paid with Stripe, the webhook confirms the payment first.
          </p>
        ) : null}
        {order && paid ? (
          <p className="lede">
            {isMock
              ? "No card was charged. This was a local test checkout and the printer order is a mock."
              : "Your portrait is in production. Printed & framed in the USA."}
          </p>
        ) : null}
      </div>

      {order && paid ? (
        <div className="success-grid">
          <section className="success-card">
            <p className="step-kicker">Your order</p>
            <h2>{order.styleName}</h2>
            <dl className="success-details">
              <div>
                <dt>Portrait</dt>
                <dd>
                  {order.orderSelection?.pack === "two_pack"
                    ? "2-Pack · Two 12×16\" framed portraits"
                    : "12×16\" framed portrait"}
                </dd>
              </div>
              <div>
                <dt>Frame</dt>
                <dd>{frameName}</dd>
              </div>
              <div>
                <dt>Digital file</dt>
                <dd>{order.orderSelection?.digitalBump ? "Included" : "Not included"}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{quote ? formatUsd(quote.amountCents) : "—"}</dd>
              </div>
              <div>
                <dt>Order</dt>
                <dd>pl{order.id}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  {order.fulfillmentStatus === "failed"
                    ? "Needs attention"
                    : order.fulfillmentStatus === "ordered"
                      ? order.artelo?.isTestOrder
                        ? "Test order ready"
                        : "Sent to print"
                      : "Preparing your order"}
                </dd>
              </div>
            </dl>
            {order.fulfillmentStatus === "failed" ? (
              <p className="form-error" role="alert">
                {order.fulfillmentError || "We could not finish preparing the order yet."}
              </p>
            ) : null}
            {order.artelo ? (
              <p className="fine-print">
                Printer reference {order.artelo.id} · {order.artelo.mode} · {order.artelo.status}
                {order.artelo.isTestOrder ? " · test order, not produced or shipped" : ""}
              </p>
            ) : (
              <p className="fine-print">
                {order.fulfillmentStatus === "failed"
                  ? "We have your payment. Please check back shortly or contact support."
                  : "Finalising the print master and printer order…"}
              </p>
            )}
            <p className="fine-print">
              {order.checkoutSessionId ? `Checkout ref ${order.checkoutSessionId}` : ""}
            </p>
          </section>

          <section className="success-reveal">
            <p className="step-kicker">Included with every order</p>
            <h2>Your Gift Reveal is ready</h2>
            <p>
              Print it, fold it, put it in an envelope. It&apos;s how they find out — even before the box shows up.
            </p>
            {order.giftRevealReady ? (
              <a
                className="button button-lg"
                href={`/api/orders/gift-reveal?session_id=${encodeURIComponent(sessionId)}`}
                target="_blank"
                rel="noreferrer"
              >
                Download Gift Reveal (PDF)
              </a>
            ) : (
              <p className="fine-print">Preparing your printable Gift Reveal…</p>
            )}
            {order.orderSelection?.digitalBump ? (
              order.digitalFileReady ? (
                <a
                  className="button-secondary"
                  href={`/api/orders/digital?session_id=${encodeURIComponent(sessionId)}`}
                >
                  Download Your Digital File
                </a>
              ) : (
                <p className="fine-print">Preparing your high-resolution digital file…</p>
              )
            ) : null}
            <p className="fine-print">
              {copy.loading.quality_facts[3]} We keep your photo for 30 days after delivery, then delete it.
            </p>
          </section>
        </div>
      ) : null}

      {order && !paid ? (
        <p className="lede">We&apos;re confirming your payment with Stripe. This page updates automatically.</p>
      ) : null}

      <div className="actions success-actions">
        <Link className="button-secondary" href="/">
          Back to Posterlab
        </Link>
      </div>
    </div>
  );
}
