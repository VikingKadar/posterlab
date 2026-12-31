"use client";

import { useId, useRef, useState } from "react";
import { usePrivacyChoices } from "@/lib/privacy-client";

type Options = { analytics: boolean; ads: boolean };
const shortcutStyle = "min-h-12 cursor-pointer border border-ink px-2 py-2 font-semibold hover:bg-linen disabled:cursor-wait disabled:opacity-60";

export function PrivacyChoices() {
  const { ready, enabled, decided, analytics, ads, gpc, saving, error, save } = usePrivacyChoices();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [draft, setDraft] = useState<Partial<Options>>({});
  const selected = {
    analytics: draft.analytics ?? analytics,
    ads: !gpc && (draft.ads ?? ads),
  };

  function open() {
    setDraft({});
    dialog.current?.showModal();
    title.current?.focus();
  }

  async function apply(choices: Options) {
    if (!ready || saving) return;
    const saved = await save({ analytics: choices.analytics, ads: !gpc && choices.ads });
    if (saved) dialog.current?.close();
  }

  return (
    <div className="mt-5 border-t border-hairline pt-3 text-small text-ink">
      <div className="flex flex-wrap items-center gap-x-6">
        <button type="button" className="min-h-11 cursor-pointer font-semibold underline underline-offset-4"
          aria-haspopup="dialog" aria-controls={id} onClick={open}>
          Your Privacy Choices
        </button>
        <p role="status" className="text-umber">
          {ready && (decided ? (
            <>Analytics {analytics ? "allowed" : "off"}. Ad measurement {ads && !gpc ? "allowed" : "off"}.</>
          ) : "Optional tracking is off until you choose.")}
          {gpc && " Global Privacy Control is on."}
        </p>
      </div>
      <dialog ref={dialog} id={id} aria-labelledby={id + "-title"} aria-describedby={id + "-intro"}
        onCancel={event => { if (saving) event.preventDefault(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain bg-paper p-4 text-small text-ink backdrop:bg-ink/50 sm:p-6">
        <h2 ref={title} id={id + "-title"} tabIndex={-1} className="font-serif text-h2 font-medium">
          Your Privacy Choices
        </h2>
        <p id={id + "-intro"} className="mt-2 text-umber">
          {ready && !enabled && "Optional tracking is currently disabled. "}
          You can shop without optional tracking and change your choices here anytime.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className={shortcutStyle} disabled={!ready || saving}
            onClick={() => apply({ analytics: false, ads: false })}>
            Reject optional
          </button>
          <button type="button" className={shortcutStyle} disabled={!ready || saving}
            onClick={() => apply({ analytics: true, ads: !gpc })}>
            {gpc ? "Accept analytics" : "Accept optional"}
          </button>
        </div>
        <fieldset disabled={!ready || saving} className="mt-4 border-y border-rule">
          <legend className="sr-only">Choose individually</legend>
          <label className="flex cursor-pointer items-start gap-3 py-3">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ink" checked={selected.analytics}
              onChange={event => setDraft({ ...draft, analytics: event.target.checked })} />
            <span>
              <span className="block text-body font-semibold">Analytics</span>
              <span className="text-umber">Allow PostHog to measure public page visits and purchases.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 border-t border-hairline py-3 has-disabled:cursor-default">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ink" checked={selected.ads} disabled={gpc}
              onChange={event => setDraft({ ...draft, ads: event.target.checked })} />
            <span>
              <span className="block text-body font-semibold">Ad measurement</span>
              <span className="text-umber">
                {gpc ? "Global Privacy Control is on, so ad measurement stays off." :
                  "Allow Meta to measure public page visits and purchases for ad reporting."}
              </span>
            </span>
          </label>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-error">{error}</p>}
        <button type="button" className="mt-4 min-h-12 w-full cursor-pointer bg-ink px-3 py-2 text-body font-semibold text-paper disabled:cursor-wait disabled:opacity-60"
          disabled={!ready || saving} onClick={() => apply(selected)}>
          {saving ? "Saving…" : "Save choices"}
        </button>
        <div className="mt-1 flex justify-between gap-4 underline-offset-4">
          <a href="/privacy" referrerPolicy="no-referrer" className="inline-flex min-h-11 items-center underline">Privacy Policy</a>
          <button type="button" className="min-h-11 cursor-pointer px-2 underline disabled:opacity-60" disabled={saving} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </div>
      </dialog>
    </div>
  );
}
