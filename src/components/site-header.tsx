import Link from "next/link";
import { copy } from "@/lib/copy";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 md:h-16 md:px-10">
        <Link href="/" aria-label="Posterlab home" className="font-serif text-[21px] font-medium tracking-[0.12em]">
          Posterlab
        </Link>
        <nav className="hidden items-center gap-6 text-small text-umber md:flex" aria-label="Main">
          <Link href="/#styles" className="hover:text-ink">
            Styles
          </Link>
          <Link href="/#how-it-works" className="hover:text-ink">
            How It Works
          </Link>
          <Link href="/#faq" className="hover:text-ink">
            FAQ
          </Link>
        </nav>
        <Link
          href="/create"
          className="inline-flex min-h-11 items-center justify-center rounded-ui bg-ink px-4 text-[15px] font-semibold text-paper transition-colors hover:bg-ink-hover"
        >
          {copy.nav.cta}
        </Link>
      </div>
    </header>
  );
}
