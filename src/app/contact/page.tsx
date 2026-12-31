import type { Metadata } from "next";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Posterlab about a preview, an order, or a damaged portrait.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-serif text-h1 text-balance">Contact</h1>
      <p className="mt-3 text-umber">
        Write to us about a preview, a payment, an order, or a damaged portrait.
      </p>
      <p className="mt-4">
        <a className="font-semibold underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>
          {SUPPORT_EMAIL}
        </a>
      </p>
      <p className="mt-6 text-small text-umber">
        {COMPANY.legalName}
        <br />
        {COMPANY.street}
        <br />
        {COMPANY.country}
      </p>
      <p className="mt-6 text-small text-umber">
        Include your order number if you have one. If a payment is unclear, please don’t pay again.
        Don’t email card details, passwords, private links, or original photos.
      </p>
      <p className="mt-3 text-small text-umber">
        For a damaged or misprinted portrait, report the issue within 14 days of delivery.
      </p>
    </main>
  );
}
