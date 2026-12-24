import { cutoffSnapshot } from "@/lib/cutoff";

export function CutoffBanner() {
  const cutoff = cutoffSnapshot();
  return (
    <div className="border-b border-hairline bg-linen px-5 py-2 text-center text-small text-ink" role="status">
      {cutoff.banner}
    </div>
  );
}
