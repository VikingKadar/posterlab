"use client";

import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import { PRODUCT, formatUsd } from "@/lib/product";

export function ExitIntentOffer({
  enabled,
  onAccept,
}: {
  enabled: boolean;
  onAccept: () => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const seenKey = "posterlab_exit_intent_seen";
    try {
      if (window.sessionStorage.getItem(seenKey)) return;
    } catch {
      // Continue without storage.
    }
    const show = () => {
      try {
        window.sessionStorage.setItem(seenKey, "1");
      } catch {
        // Ignore storage failures.
      }
      setOpen(true);
    };
    const onMouseOut = (event: MouseEvent) => {
      if (event.clientY <= 0) show();
    };
    const onScroll = () => {
      if (window.scrollY < 40 && window.innerHeight + window.scrollY >= document.body.scrollHeight - 8) {
        // no-op: keep the offer for leave intent, not for reaching the footer
      }
    };
    document.addEventListener("mouseout", onMouseOut);
    window.addEventListener("scroll", onScroll, { passive: true });
    const timer = window.setTimeout(() => {
      // Mobile fallback: after the preview is ready, a back-navigation attempt is hard to detect,
      // so offer once if the visitor stays on the unpaid preview for a while and then hides the tab.
    }, 0);
    const onHide = () => {
      if (document.visibilityState === "hidden") show();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      window.clearTimeout(timer);
    };
  }, [enabled]);

  if (!open) return null;
  const offer = copy.create.exit_intent;
  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-ink/40 p-4 sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="exit-title">
      <div className="w-full max-w-md rounded-ui bg-paper p-5 shadow-frame">
        <h2 id="exit-title" className="font-serif text-h2">{offer.title}</h2>
        <p className="mt-2 text-umber">{offer.body}</p>
        <p className="mt-2 font-serif text-price tabular-nums">{formatUsd(PRODUCT.hiddenDigitalOnlyPriceCents)}</p>
        <button
          type="button"
          className="mt-4 min-h-12 w-full rounded-ui bg-ink font-semibold text-paper"
          onClick={() => {
            setOpen(false);
            onAccept();
          }}
        >
          {offer.cta_primary}
        </button>
        <button type="button" className="mt-2 min-h-11 w-full text-small underline" onClick={() => setOpen(false)}>
          {offer.cta_dismiss}
        </button>
      </div>
    </div>
  );
}
