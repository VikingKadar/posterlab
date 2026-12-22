import Link from "next/link";
import { copy } from "@/lib/copy";

const helpLinks = [
  { label: "About", href: "/about" },
  { label: "Shipping & Returns", href: "/shipping-returns" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-rule px-5 py-10">
      <div className="mx-auto max-w-6xl">
        <p className="font-serif text-[22px] font-medium">Posterlab</p>
        <p className="mt-2 max-w-xl text-small text-umber">{copy.footer.tagline}</p>
        <nav className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-small" aria-label="Footer">
          {helpLinks.map((link) => (
            <Link key={link.href} href={link.href} className="text-ink underline-offset-4 hover:underline">
              {link.label}
            </Link>
          ))}
          <Link href="/create" className="text-ink underline-offset-4 hover:underline">
            {copy.nav.cta}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
