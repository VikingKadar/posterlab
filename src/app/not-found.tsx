import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <div className="wrap">
        <h1>That page is not here.</h1>
        <p className="lede">
          <Link href="/">Back to Posterlab</Link>
        </p>
      </div>
    </main>
  );
}
