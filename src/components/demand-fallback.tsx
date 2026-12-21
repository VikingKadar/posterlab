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
      <div className="demand-fallback" role="status">
        <p className="demand-title">You&apos;re on the list.</p>
        <p>We&apos;ll let you know when previews are available again.</p>
      </div>
    );
  }

  return (
    <div className="demand-fallback">
      <p className="demand-title">High demand right now, leave your email</p>
      <form className="demand-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="demand-email">
          Email address
        </label>
        <input id="demand-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
        <button className="button" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Saving…" : "Leave my email"}
        </button>
      </form>
      {message ? (
        <p className="form-error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
