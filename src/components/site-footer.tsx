import Link from "next/link";
import { PrivacyChoices } from "@/components/privacy-choices";
import { copy } from "@/lib/copy";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site-config";

const helpLinks = [
  { label: "Portrait packages", href: "/products/custom-pet-portrait-single" },
  { label: "Valentine’s gifts", href: "/valentines-pet-portrait" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Order status", href: "/order-status" },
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
        <address className="mt-2 text-small text-umber not-italic">
          {COMPANY.legalName}, {COMPANY.street}, {COMPANY.country} · <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">{SUPPORT_EMAIL}</a>
        </address>
        <nav className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-small" aria-label="Footer">
          {helpLinks.map((link) => link.href === "/order-status" ? (
            <a key={link.href} href={link.href} className="inline-flex min-h-11 items-center text-ink underline-offset-4 hover:underline">
              {link.label}
            </a>
          ) : (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center text-ink underline-offset-4 hover:underline">
              {link.label}
            </Link>
          ))}
          <Link href="/create" className="inline-flex min-h-11 items-center text-ink underline-offset-4 hover:underline">
            {copy.nav.cta}
          </Link>
        </nav>
        <PrivacyChoices />
      </div>
    </footer>
  );
}
