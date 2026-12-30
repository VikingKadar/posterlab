"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { US_STATES } from "@/lib/shipping";
import { copy } from "@/lib/copy";
import { formatUsd } from "@/lib/product";

export function MockCheckout({ previewId, version, amountCents, digitalOnly, localTest }: {
  previewId: string;
  version: string;
  amountCents: number;
  digitalOnly?: boolean;
  localTest: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [changed, setChanged] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || changed || !ready) return;
    setError(null);
    const form = new FormData(event.currentTarget);
    const shipping = localTest ? undefined : {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      street1: String(form.get("street1") ?? ""),
      street2: String(form.get("street2") ?? ""),
      city: String(form.get("city") ?? ""),
      state: String(form.get("state") ?? ""),
      zipcode: String(form.get("zipcode") ?? ""),
      country: "US",
    };
    setSubmitting(true);
    try {
      const response = await fetch("/api/checkout/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previewId, version, shipping }),
      });
      const payload = (await response.json()) as { redirect?: string; error?: string };
      if (response.status === 409) setChanged(true);
      if (!response.ok || !payload.redirect) throw new Error(payload.error || "Could not simulate payment.");
      window.location.href = payload.redirect;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not simulate payment.");
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" method="post" onSubmit={onSubmit}>
      <p className="rounded-ui border-l-4 border-burgundy bg-linen p-3 text-small text-ink" role="status">
        {localTest ? copy.create.checkout.test.notice : "This is a local test checkout. No card will be charged."}
      </p>
      {!localTest && <ShippingFields />}
      {error && <p className="rounded-ui bg-white p-3 text-error" role="alert">{error}</p>}
      {changed ? (
        <button type="button" className="min-h-14 w-full rounded-ui bg-ink font-semibold text-paper"
          onClick={() => window.location.reload()}>Review latest order</button>
      ) : (
        <button className="min-h-14 w-full rounded-ui bg-ink font-semibold text-paper disabled:opacity-70" type="submit" disabled={!ready || submitting}>
          {submitting ? "Preparing your order…" : `${localTest ? "Place test order" : "Place order"} · ${formatUsd(amountCents)}`}
        </button>
      )}
      {!localTest && (
        <p className="text-small text-umber">
          Test total · {formatUsd(amountCents)} · {digitalOnly ? "Digital file only" : "US shipping only"}
        </p>
      )}
      <Link className="inline-flex min-h-11 items-center rounded-ui border border-ink px-4 font-medium text-ink" href={`/preview/${previewId}`}>
        Back to preview
      </Link>
    </form>
  );
}

function ShippingFields() {
  const fieldClass = "min-h-12 w-full rounded-ui border border-rule bg-white px-3";
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="text-small font-semibold">Recipient name</span>
          <input name="name" type="text" autoComplete="name" required className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span className="text-small font-semibold">Email</span>
          <input name="email" type="email" autoComplete="email" required className={fieldClass} />
        </label>
      </div>
      <label className="grid gap-1">
        <span className="text-small font-semibold">Street address</span>
        <input name="street1" type="text" autoComplete="address-line1" required className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span className="text-small font-semibold">Apartment, suite (optional)</span>
        <input name="street2" type="text" autoComplete="address-line2" className={fieldClass} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="text-small font-semibold">City</span>
          <input name="city" type="text" autoComplete="address-level2" required className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span className="text-small font-semibold">State</span>
          <select name="state" autoComplete="address-level1" required defaultValue="CA" className={fieldClass}>
            {US_STATES.map((state) => (
              <option key={state.code} value={state.code}>
                {state.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-small font-semibold">ZIP code</span>
          <input name="zipcode" type="text" inputMode="numeric" autoComplete="postal-code" required className={fieldClass} />
        </label>
      </div>
    </>
  );
}
