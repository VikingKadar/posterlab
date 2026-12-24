"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";

const LINKS = [
  { href: "/#styles", label: "Styles" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#packages", label: "Packages" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  const path = usePathname();
  const focused = path === "/create" || path.startsWith("/preview/") || path.startsWith("/products/");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <header className="border-b border-hairline bg-paper">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-5 md:h-16 md:px-10">
        <Link href="/" aria-label="Posterlab home" className="font-serif text-[21px] font-medium tracking-[0.12em]">
          Posterlab
        </Link>
        {!focused && (
          <>
            <nav className="hidden items-center gap-6 text-small text-umber md:flex" aria-label="Main">
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href} className="hover:text-ink">
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-3">
              <Link href="/create" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4 hover:text-burgundy">
                {copy.nav.cta}
              </Link>
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center md:hidden"
                aria-expanded={open}
                aria-controls="mobile-nav"
                onClick={() => setOpen((value) => !value)}
              >
                <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
                <span aria-hidden="true" className="text-lg leading-none">{open ? "×" : "☰"}</span>
              </button>
            </div>
          </>
        )}
      </div>
      {!focused && open ? (
        <nav id="mobile-nav" className="border-t border-hairline px-5 py-3 md:hidden" aria-label="Mobile">
          <ul className="space-y-1">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="flex min-h-11 items-center text-ink" onClick={() => setOpen(false)}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/order-status" className="flex min-h-11 items-center text-ink" onClick={() => setOpen(false)}>
                Order status
              </Link>
            </li>
            <li>
              <Link href="/contact" className="flex min-h-11 items-center text-ink" onClick={() => setOpen(false)}>
                Contact
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
