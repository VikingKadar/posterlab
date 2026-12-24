import { publicStorefront } from "@/lib/storefront";
import type { IntegrationStatus } from "@/lib/types";

export function TestBanner({ status }: { status: IntegrationStatus }) {
  if (publicStorefront(status)) return null;
  const live = status.payments === "live" || status.printer === "live";
  return (
    <div className="bg-linen px-3 py-1 text-center text-small text-umber" role="status">
      {live ? "Staging site. Live payments or printing enabled." : "Test store. No real orders."}
    </div>
  );
}
