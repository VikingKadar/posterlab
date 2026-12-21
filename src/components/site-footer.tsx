import Link from "next/link";
import { copy } from "@/lib/copy";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div>
          <p className="footer-brand">Posterlab</p>
          <p>{copy.upload.privacy_promise}</p>
        </div>
        <div className="footer-links">
          <Link href="/privacy">Photo retention</Link>
          <Link href="/create">Preview Your Pet Free</Link>
        </div>
      </div>
    </footer>
  );
}
