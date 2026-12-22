"use client";

import { useState, type FormEvent } from "react";

export function DemandFallback({ source = "high-demand" }: { source?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    setState("sending");
    setMessage(null);
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Could not save your email.");
      setState("done");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Could not save your email.");
    }
  }

  if (state === "done") {
    return (
      <div className="mt-4 rounded-ui border border-rule bg-linen p-5" role="status">
        <p className="font-serif text-xl">You&apos;re on the list.</p>
        <p className="mt-1 text-umber">We&apos;ll let you know when previews are available again.</p>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-ui border border-rule bg-linen p-5">
      <p className="font-serif text-xl">High demand right now, leave your email</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="demand-email">
          Email address
        </label>
        <input
          id="demand-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          required
          className="min-h-12 flex-1 rounded-ui border border-rule bg-white px-3"
        />
        <button
          className="min-h-12 rounded-ui bg-ink px-4 font-semibold text-paper disabled:opacity-70"
          type="submit"
          disabled={state === "sending"}
        >
          {state === "sending" ? "Saving…" : "Leave my email"}
        </button>
      </form>
      {message ? (
        <p className="mt-3 rounded-ui bg-white p-3 text-error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
