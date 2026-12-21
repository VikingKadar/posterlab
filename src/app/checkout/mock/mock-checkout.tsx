"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { US_STATES } from "@/lib/shipping";

export function MockCheckout({ previewId }: { previewId: string }) {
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
      if (!response.ok || !payload.redirect) {
        throw new Error(payload.error || "Could not simulate payment.");
      }
      window.location.href = payload.redirect;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not simulate payment.");
      setSubmitting(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={onSubmit}>
      <p className="alert" role="status">
        Stripe is not configured. This page simulates a paid Checkout session. No card is charged,
        and the printer order is a local mock.
      </p>
      <label className="field">
        <span>Recipient name</span>
        <input name="name" type="text" autoComplete="name" required />
      </label>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label className="field">
        <span>Street address</span>
        <input name="street1" type="text" autoComplete="address-line1" required />
      </label>
      <label className="field">
        <span>Apartment, suite (optional)</span>
        <input name="street2" type="text" autoComplete="address-line2" />
      </label>
      <label className="field">
        <span>City</span>
        <input name="city" type="text" autoComplete="address-level2" required />
      </label>
      <label className="field">
        <span>State</span>
        <select name="state" autoComplete="address-level1" required defaultValue="CA">
          {US_STATES.map((state) => (
            <option key={state.code} value={state.code}>
              {state.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>ZIP code</span>
        <input name="zipcode" type="text" inputMode="numeric" autoComplete="postal-code" required />
      </label>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? "Making the print file…" : "Simulate test payment · $89"}
        </button>
        <Link className="button-secondary" href={`/preview/${previewId}`}>
          Back to preview
        </Link>
      </div>
    </form>
  );
}
