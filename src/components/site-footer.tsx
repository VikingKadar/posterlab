import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <p>
          Posterlab makes one product: a framed 12×16 portrait. Uploads and generated images are
          kept for 30 days.
        </p>
        <div className="footer-links">
          <Link href="/privacy">Photo retention</Link>
          <Link href="/create">Create a preview</Link>
        </div>
      </div>
    </footer>
  );
}
