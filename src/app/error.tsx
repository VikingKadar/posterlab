"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <div className="wrap">
        <h1>Something went wrong.</h1>
        <p className="lede">Try the page again. If it keeps failing, start a new preview.</p>
        <button className="button" type="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
