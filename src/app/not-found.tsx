import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-serif text-h1">That page is not here.</h1>
      <p className="mt-2 text-umber">
        <Link href="/" className="text-ink underline underline-offset-4">
          Back to Posterlab
        </Link>
      </p>
    </main>
  );
}
