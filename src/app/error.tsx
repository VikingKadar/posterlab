"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-serif text-h1">Something went wrong.</h1>
      <p className="mt-2 text-umber">Try the page again. If it keeps failing, start a new preview.</p>
      <button className="mt-4 min-h-12 rounded-ui bg-ink px-5 font-semibold text-paper" type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
