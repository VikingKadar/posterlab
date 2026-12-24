import { cutoffSnapshot } from "@/lib/cutoff";

export function DeliveryNote({ className = "" }: { className?: string }) {
  const cutoff = cutoffSnapshot();
  return (
    <div className={`text-small text-umber ${className}`}>
      <p>{cutoff.productionNote}</p>
      <p className="mt-1">{cutoff.deliveryNote}</p>
    </div>
  );
}
