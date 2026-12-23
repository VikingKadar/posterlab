"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { copy } from "@/lib/copy";

export function SiteHeader() {
  const path = usePathname();
  const focused = path === "/create" || path.startsWith("/preview/") || path.startsWith("/products/");
  return (
    <header className="border-b border-hairline bg-paper">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-5 md:h-16 md:px-10">
        <Link href="/" aria-label="Posterlab home" className="font-serif text-[21px] font-medium tracking-[0.12em]">
          Posterlab
        </Link>
        {!focused && (
          <>
            <nav className="hidden items-center gap-6 text-small text-umber md:flex" aria-label="Main">
              <Link href="/#styles" className="hover:text-ink">Styles</Link>
              <Link href="/#how-it-works" className="hover:text-ink">How It Works</Link>
              <Link href="/#packages" className="hover:text-ink">Packages</Link>
              <Link href="/#faq" className="hover:text-ink">FAQ</Link>
            </nav>
            <Link href="/create" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4 hover:text-burgundy">
              {copy.nav.cta}
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
