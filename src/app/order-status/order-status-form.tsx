"use client";

import { useState, type FormEvent } from "react";
import { SUPPORT_EMAIL } from "@/lib/site-config";

type StatusResponse = {
  orderId?: string;
  styleName?: string;
  fulfillmentStatus?: string;
  expectedDelivery?: string | null;
  paid?: boolean;
  error?: string;
};

export function OrderStatusForm() {
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StatusResponse | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const response = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: String(form.get("orderId") ?? ""),
          email: String(form.get("email") ?? ""),
        }),
      });
      const payload = (await response.json()) as StatusResponse;
      if (!response.ok) throw new Error(payload.error || "We couldn't find that order.");
      setResult(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `We couldn't find that order. Write to ${SUPPORT_EMAIL}.`);
    } finally {
      setPending(false);
    }
  }

  const fieldClass = "min-h-12 w-full rounded-ui border border-rule bg-white px-3";

  return (
    <form className="mt-6 space-y-4" onSubmit={onSubmit}>
      <label className="grid gap-1">
        <span className="text-small font-semibold">Order number</span>
        <input name="orderId" required className={fieldClass} placeholder="pl…" autoComplete="off" />
      </label>
      <label className="grid gap-1">
        <span className="text-small font-semibold">Email</span>
        <input name="email" type="email" required className={fieldClass} autoComplete="email" />
      </label>
      {error ? <p className="text-error" role="alert">{error}</p> : null}
      <button className="min-h-12 w-full rounded-ui bg-ink font-semibold text-paper disabled:opacity-70" disabled={pending} type="submit">
        {pending ? "Looking up…" : "Check status"}
      </button>
      {result ? (
        <div className="rounded-ui border border-rule bg-white p-4" role="status">
          <p className="font-semibold">{result.orderId}</p>
          <p className="mt-1 text-umber">{result.styleName}</p>
          <p className="mt-1 text-small text-umber">Status: {result.fulfillmentStatus}</p>
          {result.expectedDelivery ? <p className="mt-1 text-small text-umber">Delivery: {result.expectedDelivery}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
