import { copy } from "@/lib/copy";

export function AiDisclosure({ className = "" }: { className?: string }) {
  return <p className={`text-small text-umber ${className}`}>{copy.hero.cta_microcopy}</p>;
}
