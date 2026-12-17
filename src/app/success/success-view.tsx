"use client";

import { useEffect, useState } from "react";
import type { PublicPreview } from "@/lib/types";

export function SuccessView({ sessionId }: { sessionId: string }) {
  const [order, setOrder] = useState<PublicPreview | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    if (order?.fulfillmentStatus === "ordered" || order?.fulfillmentStatus === "failed") return;
    let stopped = false;
    async function load() {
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
    }
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 2000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [sessionId, order?.fulfillmentStatus]);

  const waiting = !order || order.fulfillmentStatus === "idle" || order.fulfillmentStatus === "generating";

  return (
    <div>
      <p className="eyebrow">Order</p>
      <h1>{order?.checkoutMode === "mock" ? "Test payment recorded." : "Payment received."}</h1>
      {!sessionId ? <p className="lede">This page needs a checkout session.</p> : null}
      {missing && !order ? (
        <p className="lede">
          This checkout is not on file yet. If you paid with Stripe, the webhook confirms the
          payment and then makes the print file.
        </p>
      ) : null}
      {order ? (
        <>
          <p className="lede">
            {order.checkoutMode === "mock"
              ? "No card was charged. This was a local simulation."
              : "Stripe confirmed Checkout. A test key does not charge a real card."}{" "}
            {order.artelo?.isTestOrder
              ? "The printer order is a test and will not be produced or shipped."
              : "The printer order was sent as a live order."}
          </p>
          <div className="card">
            <h2>{order.styleName}</h2>
            <p>Reference {order.checkoutSessionId}</p>
            <p>
              Print file:{" "}
              {waiting
                ? "being made"
                : order.fulfillmentStatus === "ordered"
                  ? "ready and sent"
                  : "not finished"}
            </p>
            {order.artelo ? (
              <p>
                Printer reference {order.artelo.id} · {order.artelo.status} · {order.artelo.mode}
              </p>
            ) : null}
            {order.fulfillmentError ? (
              <p className="alert" role="alert">
                {order.fulfillmentError}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
