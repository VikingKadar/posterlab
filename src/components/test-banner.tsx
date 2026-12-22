import type { IntegrationStatus } from "@/lib/types";

const imageLabel = { mock: "mock placeholders", gemini: "Gemini" } as const;
const paymentLabel = { mock: "simulated checkout", test: "Stripe test keys", live: "Stripe live key" } as const;
const printerLabel = { mock: "printer not contacted", test: "Artelo test orders", live: "Artelo live orders" } as const;

export function TestBanner({ status }: { status: IntegrationStatus }) {
  const hide = process.env.NEXT_PUBLIC_HIDE_TEST_BANNER === "true" && status.payments !== "live";
  if (hide) return null;
  const live = status.payments === "live" || status.printer === "live";
  return (
    <div
      className={`flex flex-wrap justify-center gap-x-3 gap-y-1 px-4 py-2 text-xs ${live ? "bg-burgundy text-paper" : "bg-ink text-paper"}`}
      role="status"
    >
      <strong>{live ? "Live payment or print mode is on." : "Test mode."}</strong>
      <span>
        Images: {imageLabel[status.image]}. Payments: {paymentLabel[status.payments]}. Printing:{" "}
        {printerLabel[status.printer]}.
      </span>
    </div>
  );
}
