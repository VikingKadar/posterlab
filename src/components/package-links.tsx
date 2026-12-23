import Link from "next/link";
import { offers } from "@/lib/catalog";
import { copy } from "@/lib/copy";
import { formatUsd } from "@/lib/product";

export function PackageLinks({ selected }: { selected?: string }) {
  return (
    <nav className="mx-auto mt-9 max-w-3xl" aria-labelledby="packages">
      <h2 id="packages" className="mb-3 font-serif text-h2">{copy.catalog.compare}</h2>
      {offers.map((other) => (
        <Link key={other.sku} href={other.path} aria-current={other.slug === selected ? "page" : undefined}
          className="flex min-h-12 items-center justify-between gap-4 border-t border-rule py-2 hover:underline aria-current:font-semibold aria-current:text-burgundy">
          <span>{other.name}</span><span className="tabular-nums">{formatUsd(other.price)}</span>
        </Link>
      ))}
    </nav>
  );
}
