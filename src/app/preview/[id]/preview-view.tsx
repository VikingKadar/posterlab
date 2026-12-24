"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { DemandFallback } from "@/components/demand-fallback";
import { DeliveryNote } from "@/components/delivery-note";
import { ExitIntentOffer } from "@/components/exit-intent";
import { findOffer } from "@/lib/catalog";
import { copy, fillCopy, previewCount } from "@/lib/copy";
import { formatUsd, FRAME_OPTIONS, getFrame, PACK_IDS, PRODUCT, quoteOrder, type OrderSelection, type FrameId, type PackId } from "@/lib/product";
import { fireMetaPixelForEvent, getAttribution, getAttributionState, trackBrowserEvent } from "@/lib/tracking-client";
import type { PublicPreview } from "@/lib/types";

type CheckoutResult = {
  url?: string;
  mode?: "stripe" | "mock";
  eventId?: string;
  isNew?: boolean;
  valueDollars?: number;
  currency?: "USD";
  items?: string[];
  frame?: FrameId;
  pack?: PackId;
  digital_bump?: boolean;
  error?: string;
};

type PreviewProps = {
  initial: PublicPreview;
  remaining: number | null;
  selection: OrderSelection;
  recoveryUrl: string;
  stripe: boolean;
  offerSlug?: string;
};

export function PreviewView({ initial, remaining: initialRemaining, selection, recoveryUrl, stripe, offerSlug }: PreviewProps) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [frame, setFrame] = useState<FrameId>(selection.frame);
  const [pack, setPack] = useState<PackId>(selection.pack);
  const [digitalBump, setDigitalBump] = useState(selection.digitalBump);
  const [digitalOnly, setDigitalOnly] = useState(Boolean(selection.digitalOnly));
  const [remaining, setRemaining] = useState(initialRemaining);
  const [manualCopy, setManualCopy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [slow, setSlow] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const [imageState, setImageState] = useState<"loading" | "ready" | "error">("loading");
  const portrait = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // A server-rendered image may have finished loading before hydration.
    const image = portrait.current;
    if (image?.complete) setImageState(image.naturalWidth ? "ready" : "error");
  }, [imageAttempt, preview.status]);
  const working = preview.status === "queued" || preview.status === "processing";
  const trackedGenerated = useRef(false);
  const quote = useMemo(
    () => quoteOrder({ frame, pack, digitalBump, digitalOnly }, preview.styleName),
    [frame, pack, digitalBump, digitalOnly, preview.styleName],
  );

  async function copyRecoveryLink() {
    try {
      await navigator.clipboard.writeText(recoveryUrl);
      setManualCopy(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setManualCopy(true);
    }
  }

  useEffect(() => {
    if (!working || missing) return;
    let stopped = false;
    let timer: number;
    let request: AbortController | undefined;
    const slowTimer = window.setTimeout(() => setSlow(true), 22_000);
    async function poll() {
      request = new AbortController();
      const timeout = window.setTimeout(() => request?.abort(), 10_000);
      try {
        const response = await fetch("/api/previews/" + preview.id, { cache: "no-store", signal: request.signal });
        if (stopped) return;
        if (response.status === 404 || response.status === 410) {
          setMissing(true);
          return;
        }
        if (!response.ok) throw new Error();
        const next = await response.json() as PublicPreview & { remaining?: number | null };
        if (stopped) return;
        setOffline(false);
        setPreview(next);
        if (next.status === "ready" || next.status === "failed") {
          setRemaining(next.remaining ?? null);
          return;
        }
      } catch {
        if (!stopped) setOffline(true);
      } finally {
        window.clearTimeout(timeout);
      }
      if (!stopped) timer = window.setTimeout(poll, 1400);
    }
    timer = window.setTimeout(poll, 1000);
    return () => {
      stopped = true;
      request?.abort();
      window.clearTimeout(timer);
      window.clearTimeout(slowTimer);
    };
  }, [preview.id, working, missing]);

  useEffect(() => {
    if (imageState !== "ready" || preview.status !== "ready" || !preview.hasPreview) return;
    const key = `posterlab:preview_generated:${preview.id}`;
    try {
      if (trackedGenerated.current || window.sessionStorage.getItem(key)) return;
      trackedGenerated.current = true;
      window.sessionStorage.setItem(key, "1");
    } catch {
      if (trackedGenerated.current) return;
      trackedGenerated.current = true;
    }
    trackBrowserEvent("preview_generated", {
      style: preview.styleId,
      preview_num: preview.previewNum === 2 ? 2 : 1,
      load_time_ms: Math.max(0, Math.round(preview.loadTimeMs ?? 0)),
    });
  }, [imageState, preview.status, preview.hasPreview, preview.id, preview.styleId, preview.previewNum, preview.loadTimeMs]);

  function changeFrame(next: FrameId) {
    if (next === frame) return;
    setFrame(next);
    trackBrowserEvent("variant_changed", { frame: next, pack, digital_bump: digitalBump });
  }

  function changePack(next: PackId) {
    if (next === pack) return;
    setPack(next);
    trackBrowserEvent("variant_changed", { frame, pack: next, digital_bump: digitalBump });
  }

  function changeDigital(next: boolean) {
    setDigitalBump(next);
    trackBrowserEvent("variant_changed", { frame, pack, digital_bump: next });
  }

  async function retry() {
    setRetrying(true);
    setError(null);
    try {
      const response = await fetch(`/api/previews/${preview.id}/retry`, { method: "POST" });
      const payload = (await response.json()) as { error?: string; code?: string };
      if (!response.ok) {
        if (payload.code === "AI_BUDGET_EXCEEDED") {
          setPreview((current) => ({ ...current, status: "failed", errorCode: payload.code, error: payload.error }));
          return;
        }
        throw new Error(payload.error || "Could not retry.");
      }
      setSlow(false);
      setOffline(false);
      setPreview({ ...preview, status: "queued", error: undefined, errorCode: undefined });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not retry.");
    } finally {
      setRetrying(false);
    }
  }

  async function order() {
    setOrdering(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewId: preview.id,
          frame,
          pack,
          digitalBump,
          digitalOnly,
          attribution: getAttribution(),
          firstTouch: getAttributionState().firstTouch,
          lastTouch: getAttributionState().lastTouch,
        }),
      });
      const payload = (await response.json()) as CheckoutResult;
      if (!response.ok || !payload.url) throw new Error(payload.error || "Could not start checkout.");
      if (payload.mode === "stripe" && payload.isNew && payload.eventId && typeof window.fbq === "function") {
        fireMetaPixelForEvent("checkout_started", payload.eventId, {
          value: payload.valueDollars ?? quote.valueDollars,
          currency: "USD",
          items: payload.items ?? quote.itemNames,
          frame: payload.frame ?? frame,
          pack: payload.pack ?? pack,
          digital_bump: payload.digital_bump ?? digitalBump,
          content_type: "product",
          content_ids: [pack === "two_pack" ? "two_pack" : "framed"],
          num_items: pack === "two_pack" ? 2 : 1,
        });
      }
      window.location.href = payload.url;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start checkout.");
      setOrdering(false);
    }
  }

  const { loading, preview: art, checkout } = copy.create;
  const again = "/create?style=" + encodeURIComponent(preview.styleId) + (offerSlug ? "&offer=" + offerSlug : "");

  if (missing) {
    return (
      <div className="mx-auto max-w-xl px-5 py-10">
        <h1 className="font-serif text-h1">{loading.missing}</h1>
        <Link className="inline-flex min-h-11 items-center underline" href={again}>{loading.another}</Link>
      </div>
    );
  }

  if (working) {
    return (
      <div className="mx-auto max-w-xl px-5 py-10 text-center" role="status" aria-live="polite">
        <h1 className="font-serif text-h1 text-balance">{loading.title}</h1>
        <p className="mt-2 text-umber">{offline ? loading.offline : slow ? loading.slow : loading.body}</p>
        <div className="mx-auto mt-8 grid aspect-[3/4] w-44 place-items-center border border-rule bg-linen" aria-hidden="true">
          <span className="size-8 rounded-full border-2 border-rule border-t-burgundy motion-safe:animate-spin" />
        </div>
      </div>
    );
  }

  if (preview.status === "failed") {
    return (
      <div className="mx-auto max-w-xl px-5 py-10">
        <h1 className="font-serif text-h1 text-balance">{loading.failed}</h1>
        {preview.errorCode === "AI_BUDGET_EXCEEDED" ? <DemandFallback source="preview_generation" /> : (
          <>
            {preview.error && <p className="mt-4 text-error" role="alert">{preview.error}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button className="min-h-12 rounded-ui bg-ink px-5 font-semibold text-paper disabled:opacity-70"
                type="button" onClick={retry} disabled={retrying}>
                {retrying ? "Trying again…" : loading.retry}
              </button>
              <Link className="inline-flex min-h-12 items-center rounded-ui border border-ink px-5" href={again}>
                {loading.another}
              </Link>
            </div>
          </>
        )}
        {error && <p className="mt-4 text-error" role="alert">{error}</p>}
      </div>
    );
  }

  const requested = findOffer(offerSlug);
  const suggestDigital = requested?.digital && !digitalBump && pack === requested.pack && !initial.orderSelection;
  const total = formatUsd(quote.amountCents);
  const locked = ordering || preview.paid;
  return (
    <div className="preview-layout mx-auto max-w-5xl px-5 pt-4 pb-8 md:pt-8">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-14">
        <section aria-label="Your framed preview" className="text-center">
          <h1 className="font-serif text-h1 text-balance">{art.title}</h1>
          <p className="text-small text-umber">{fillCopy(art.subtitle, { STYLE_NAME: preview.styleName })}</p>
          <div className="mt-3 flex justify-center bg-wall py-3 lg:py-9">
            <div className="frame w-[min(80%,27svh)] lg:w-[min(72%,32svh)]" data-frame={frame}>
              <div className="moulding">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={portrait} className="ph-no-capture" key={imageAttempt}
                  alt={preview.styleName + " portrait preview in " + getFrame(frame).name}
                  onLoad={() => setImageState("ready")} onError={() => setImageState("error")}
                  src={`/api/previews/${preview.id}/image`} />
              </div>
            </div>
          </div>
          {imageState === "error" && (
            <p className="mt-2 text-error" role="alert">
              {art.image_error}{" "}
              <button type="button" className="min-h-11 underline"
                onClick={() => { setImageState("loading"); setImageAttempt((n) => n + 1); }}>{loading.retry}</button>
            </p>
          )}
          <fieldset className="mt-3 text-left" disabled={locked}>
            <legend className="font-semibold">{art.frame_label}</legend>
            <div className="frame-options mt-1 grid grid-cols-2 gap-2">
              {FRAME_OPTIONS.map((option) => (
                <label key={option.id} className="flex min-h-12 cursor-pointer items-center gap-2 border border-rule px-2 py-2 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
                  <input type="radio" name="frame" value={option.id} checked={option.id === frame}
                    onChange={() => changeFrame(option.id)} className="size-4 shrink-0 accent-ink" />
                  <span>
                    <span className="block font-semibold">{option.name}</span>
                    <span className="block text-small leading-5 text-umber">{option.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-left text-small text-umber">{art.body}</p>
          {!preview.paid && remaining !== null && remaining > 0 && (
            <p className="flex flex-wrap items-center justify-between gap-x-3 text-small">
              <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" href={again}>
                {art.try_again}
              </Link>
              <span>{previewCount(remaining)}</span>
            </p>
          )}
        </section>

        <section aria-label="Choose and order">
          <h2 className="font-serif text-h2">{checkout.title}</h2>
          <fieldset className="mt-3 space-y-3" disabled={locked}>
            <legend className="sr-only">How many portraits?</legend>
            {PACK_IDS.map((id) => {
              const option = checkout.options[id];
              return (
                <label key={id} className="package-choice flex min-h-12 cursor-pointer items-center gap-3 rounded-ui border border-rule bg-white p-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink">
                  <input type="radio" name="pack" value={id} checked={pack === id} onChange={() => changePack(id)} className="size-5 shrink-0 accent-ink" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{option.title}</span>
                    <span className="block text-small text-umber">{option.body}</span>
                  </span>
                  <span className="font-serif text-[22px] font-medium tabular-nums">
                    {formatUsd(quoteOrder({ frame, pack: id, digitalBump: false }).amountCents)}
                  </span>
                </label>
              );
            })}
          </fieldset>
          {suggestDigital && (
            <p className="mt-3 text-small font-medium text-burgundy">
              {fillCopy(checkout.select_bundle, { TOTAL: formatUsd(requested.price) })}
            </p>
          )}
          <label className="mt-3 package-choice flex min-h-12 cursor-pointer items-center gap-3 rounded-ui border border-rule bg-white p-3 has-checked:border-ink">
            <input id="digital-file" type="checkbox" checked={digitalBump} disabled={locked} onChange={(event) => changeDigital(event.target.checked)}
              className="size-5 shrink-0 accent-ink" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{checkout.bump_digital.label}</span>
              <span className="block text-small text-umber">{checkout.bump_digital.body}</span>
            </span>
            <span className="font-medium tabular-nums">+{formatUsd(PRODUCT.digitalBumpCents)}</span>
          </label>
          <div className="mt-5 bg-linen p-4">
            <h3 className="font-serif text-[22px]">{checkout.gift_title}</h3>
            <p className="mt-1 text-small text-umber">{checkout.gift_body}</p>
            <p className="mt-2 text-small font-semibold">{checkout.summary.gift_reveal_value}</p>
          </div>
          <DeliveryNote className="mt-4" />
          <p className="mt-4 text-small text-umber">
            <Link href="/shipping-returns" className="underline underline-offset-4">{checkout.replacement}</Link>
          </p>
          {recoveryUrl && (
            <button type="button" className="mt-2 min-h-11 text-small underline underline-offset-4" onClick={copyRecoveryLink}>
              {copied ? art.copied : art.copy_link}
            </button>
          )}
          {manualCopy && (
            <label className="ph-no-capture block text-small">{art.manual}
              <input className="ph-no-capture block min-h-11 w-full border border-rule p-2" readOnly
                onFocus={(event) => event.target.select()} value={recoveryUrl} />
            </label>
          )}
        </section>
      </div>
      <div className="purchase-strip sticky bottom-0 z-20 -mx-5 mt-4 border-t border-rule bg-paper px-5 pt-2 text-center lg:mx-0">
        <div className="mx-auto max-w-lg">
          <p className="mb-1 text-small" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{total} · </span>
            {digitalOnly ? "Digital file" : `${quote.frameCount} × ${getFrame(frame).name}${digitalBump ? " + digital file" : ""}`} · {checkout.under_button[1]}
          </p>
          {error && <p className="mb-2 text-error" role="alert">{error}</p>}
          <button type="button" aria-describedby="order-ai"
            className="min-h-12 w-full rounded-ui bg-ink px-3 font-semibold text-paper tabular-nums hover:bg-ink-hover disabled:opacity-70"
            onClick={order} disabled={locked || imageState !== "ready"}>
            {preview.paid ? "Order confirmed" : ordering ? "Opening checkout…" : fillCopy(checkout.pay_button, { TOTAL: total })}
          </button>
          <p className="mt-1 text-small leading-5 text-umber" id="order-ai">
            {stripe && checkout.under_button[0] + " · "}{checkout.under_button[2]}
          </p>
        </div>
      </div>
      <ExitIntentOffer
        enabled={!preview.paid && preview.status === "ready"}
        onAccept={() => {
          setDigitalOnly(true);
          setDigitalBump(false);
        }}
      />
    </div>
  );
}
