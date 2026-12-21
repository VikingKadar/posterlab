import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link className="wordmark" href="/" aria-label="Posterlab home">
          Posterlab
        </Link>
        <span className="header-note">Valentine&apos;s Day · 2027</span>
      </div>
    </header>
  );
}
