import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link className="wordmark" href="/">
          Poster<span>lab</span>
        </Link>
        <nav className="nav" aria-label="Primary">
          <span className="nav-note">Valentine&apos;s Day 2027</span>
          <Link href="/create">Create</Link>
        </nav>
      </div>
    </header>
  );
}
