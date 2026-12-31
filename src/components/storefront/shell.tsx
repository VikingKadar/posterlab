import Link from "next/link";
import { PrivacyChoices } from "@/components/privacy-choices";
import { storefrontCollections } from "@/lib/collections";
import css from "./store.module.css";

export function CollectionShell({ children }: {children: React.ReactNode}) {
  return <>
    <div className={css.test}>Test store. No real orders.</div>
    <header className={css.top}>
      <Link href="/" aria-label="Posterlab home">Posterlab</Link>
      <nav aria-label="Collections">
        {storefrontCollections.map(c => <Link key={c.path} href={c.href}>{c.label}</Link>)}
      </nav>
    </header>
    <div id="content">{children}</div>
    <footer className={css.foot}>
      <nav aria-label="Footer">
        <Link href="/">All portraits</Link>
        <Link href="/#how-it-works">How it works</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
      <PrivacyChoices/>
    </footer>
  </>;
}
