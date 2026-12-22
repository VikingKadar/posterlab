"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { US_STATES } from "@/lib/shipping";

export function MockCheckout({ previewId, amountCents }: { previewId: string; amountCents: number }) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const shipping = {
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
        body: JSON.stringify({ previewId, shipping }),
      });
      const payload = (await response.json()) as { redirect?: string; error?: string };
      if (!response.ok || !payload.redirect) throw new Error(payload.error || "Could not simulate payment.");
      window.location.href = payload.redirect;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not simulate payment.");
      setSubmitting(false);
    }
  }

  const fieldClass = "min-h-12 w-full rounded-ui border border-rule bg-white px-3";

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <p className="rounded-ui border-l-4 border-burgundy bg-linen p-3 text-small text-ink" role="status">
        Stripe is not configured. This is a local test checkout. No card is charged and the printer order is a mock.
      </p>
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
      {error ? (
        <p className="rounded-ui bg-white p-3 text-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="min-h-14 w-full rounded-ui bg-ink font-semibold text-paper disabled:opacity-70" type="submit" disabled={submitting}>
        {submitting ? "Preparing your order…" : `Place order · $${(amountCents / 100).toFixed(amountCents % 100 === 0 ? 0 : 2)}`}
      </button>
      <p className="text-small text-umber">
        Test total: ${(amountCents / 100).toFixed(amountCents % 100 === 0 ? 0 : 2)} · US shipping only
      </p>
      <Link className="inline-flex min-h-11 items-center rounded-ui border border-ink px-4 font-medium text-ink" href={`/preview/${previewId}`}>
        Back to preview
      </Link>
    </form>
  );
}
