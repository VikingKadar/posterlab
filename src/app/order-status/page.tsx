import type { Metadata } from "next";
import { OrderStatusForm } from "@/app/order-status/order-status-form";

export const metadata: Metadata = {
  title: "Order status",
  description: "Look up a Posterlab order with the order number and the email used at checkout.",
  alternates: { canonical: "/order-status" },
  robots: { index: false, follow: true },
};

export default function OrderStatusPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-serif text-h1 text-balance">Order status</h1>
      <p className="mt-3 text-umber">
        Enter the order number from your confirmation email and the email used at checkout. Tracking is also emailed when the portrait ships.
      </p>
      <OrderStatusForm />
    </main>
  );
}
