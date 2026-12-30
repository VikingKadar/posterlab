"use client";

import Link from "next/link";
import { privacyHeaders } from "@/lib/tracking-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DemandFallback } from "@/components/demand-fallback";
import { DeliveryNote } from "@/components/delivery-note";
import { ExitIntentOffer } from "@/components/exit-intent";
import { PortraitRoom } from "@/components/portrait-room";
import { canOrderPreview, dimensionLabel, ORDER_WIDTH, type PrintWidth } from "@/components/portrait-scale";
import { findOffer } from "@/lib/catalog";
import { getCollectionForStyle } from "@/lib/collections";
import { previewChoice } from "@/lib/preview-choice";
import { copy, fillCopy, previewCount } from "@/lib/copy";
import { formatUsd, FRAME_OPTIONS, getFrame, PACK_IDS, PRODUCT, quoteOrder, type OrderSelection, type FrameId, type PackId } from "@/lib/product";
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
  localPreview?: boolean;
  showCollections?: boolean;
  offerSlug?: string;
};

export function PreviewView({ initial, remaining: initialRemaining, selection, recoveryUrl, stripe, localPreview, showCollections, offerSlug }: PreviewProps) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [product, setProduct] = useState(selection);
  const { frame, pack, digitalBump, digitalOnly } = product;
  const [room, setRoom] = useState(false);
  const [width, setWidth] = useState<PrintWidth>(ORDER_WIDTH);
  const comparing = width !== ORDER_WIDTH;
  const locked = ordering || preview.paid;
  const heading = useRef<HTMLHeadingElement>(null);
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
  const quote = useMemo(
    () => quoteOrder(product, preview.styleName),
    [product, preview.styleName],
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


  function changeFrame(next: FrameId) {
    if (next === frame && !digitalOnly) return;
    setProduct(previous => previewChoice(previous, { frame: next }));
  }

  function changePack(next: PackId) {
    if (next === pack && !digitalOnly) return;
    setProduct(previous => previewChoice(previous, { pack: next }));
  }

  function changeDigital(next: boolean) {
    setProduct(previous => previewChoice(previous, { digitalBump: next }));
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
    if (!canOrderPreview(width, imageState, locked)) return;
    setOrdering(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: privacyHeaders(),
        body: JSON.stringify({
          previewId: preview.id,
          ...quote.selection,
        }),
      });
      const payload = (await response.json()) as CheckoutResult;
      if (!response.ok || !payload.url) throw new Error(payload.error || "Could not start checkout.");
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
        <p className="mt-2 text-umber">{offline ? loading.offline : slow ? loading.slow : "You’ll see the result before you decide whether to order."}</p>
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
  const suggestDigital = !digitalOnly && requested?.digital && !digitalBump && pack === requested.pack && !initial.orderSelection;
  const total = formatUsd(quote.amountCents);
  return (
    <div className="preview-layout mx-auto max-w-5xl px-5 pt-3 pb-8 md:pt-8">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-14">
        <section aria-label={digitalOnly ? "Your digital preview" : "Your framed preview"} className="text-center">
          <h1 ref={heading} tabIndex={-1} className="font-serif text-h1 text-balance">{preview.styleName}</h1>
          {localPreview && <p className="text-small text-umber">Local preview using a photo effect</p>}
          <PortraitRoom frame={frame} digitalOnly={digitalOnly} width={width} room={room}
            onSize={setWidth} onView={setRoom} disabled={locked}>
            {/* No image optimizer or alternate high-resolution source for a customer preview. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={portrait} className="ph-no-capture" key={imageAttempt} width="600" height="800"
              alt={preview.styleName + (digitalOnly ? " digital portrait" : ` portrait preview, ${dimensionLabel(width)} in ${getFrame(frame).name}`)}
              onLoad={() => setImageState("ready")} onError={() => setImageState("error")}
              src={`/api/previews/${preview.id}/image`} />
          </PortraitRoom>
          {imageState === "error" && (
            <p className="mt-2 text-error" role="alert">
              {art.image_error}{" "}
              <button type="button" className="min-h-11 underline"
                onClick={() => { setImageState("loading"); setImageAttempt((n) => n + 1); }}>{loading.retry}</button>
            </p>
          )}
          {digitalOnly && <div role="status" className="mt-3 bg-linen p-3 text-left">
            <p className="font-semibold">Digital file only · {total}</p>
            <p className="text-small">No frame or shipping. Choose a frame or package below to switch to a print.</p>
            {!locked && <button type="button" className="min-h-11 font-semibold underline underline-offset-4"
              onClick={() => changeFrame(frame)}>Back to framed portraits</button>}
          </div>}
          <fieldset className="mx-auto mt-2 max-w-lg text-left" disabled={locked}>
            <legend className="sr-only">{art.frame_label}</legend>
            <div className="grid grid-cols-2 gap-2">
              {FRAME_OPTIONS.map((option) => (
                <label key={option.id} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 border border-rule p-2 text-small has-checked:border-ink has-checked:ring-1 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
                  <input type="radio" name="frame" value={option.id} checked={!digitalOnly && option.id === frame}
                    onChange={() => changeFrame(option.id)} className="sr-only" />
                  <span aria-hidden="true" className={`size-4 shrink-0 ${option.id === "oak" ? "bg-frame-oak" : "bg-frame-black"}`} />
                  <span className="font-semibold">{option.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {!digitalOnly && <p className="mt-3 text-small text-umber">
            {localPreview ? "The watermark is for preview only. This test won’t create a print." : art.body}
          </p>}
          {!preview.paid && remaining !== null && remaining > 0 && (
            <p className="flex flex-wrap items-center justify-between gap-x-3 text-small">
              <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                href={showCollections ? getCollectionForStyle(preview.styleId).href : "/create"}>
                Change style
              </Link>
              <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" href={again}>
                {art.try_again}
              </Link>
              <span>{previewCount(remaining)}</span>
            </p>
          )}
        </section>

        {comparing ? (
          <section aria-label="Size comparison" className="hidden lg:block">
            <h2 className="font-serif text-h2">Comparing sizes</h2>
            <p className="mt-3 text-umber">The {dimensionLabel(width)} view shows scale only. Select 12 × 16″ to see packages and pricing.</p>
          </section>
        ) : <section aria-label="Choose and order">
          <h2 className="font-serif text-h2">{digitalOnly ? "Switch to a framed portrait" : checkout.title}</h2>
          <fieldset className="mt-3 space-y-3" disabled={locked}>
            <legend className="sr-only">How many portraits?</legend>
            {PACK_IDS.map((id) => {
              const option = checkout.options[id];
              return (
                <label key={id} className="package-choice flex min-h-12 cursor-pointer items-center gap-3 rounded-ui border border-rule bg-white p-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink">
                  <input type="radio" name="pack" value={id} checked={!digitalOnly && pack === id} onChange={() => changePack(id)} className="size-5 shrink-0 accent-ink" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{option.title}</span>
                    <span className="block text-small text-umber">{showCollections && id === "two_pack" ? checkout.test.pair : option.body}</span>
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
          {!digitalOnly && <label className="mt-3 package-choice flex min-h-12 cursor-pointer items-center gap-3 rounded-ui border border-rule bg-white p-3 has-checked:border-ink">
            <input id="digital-file" type="checkbox" checked={digitalBump} disabled={locked} onChange={(event) => changeDigital(event.target.checked)}
              className="size-5 shrink-0 accent-ink" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{checkout.bump_digital.label}</span>
              <span className="block text-small text-umber">{showCollections ? checkout.test.file : checkout.bump_digital.body}</span>
            </span>
            <span className="font-medium tabular-nums">+{formatUsd(PRODUCT.digitalBumpCents)}</span>
          </label>}
          {!digitalOnly && !localPreview && <><div className="mt-5 bg-linen p-4">
            <h3 className="font-serif text-[22px]">{checkout.gift_title}</h3>
            <p className="mt-1 text-small text-umber">{checkout.gift_body}</p>
            <p className="mt-2 text-small font-semibold">{checkout.summary.gift_reveal_value}</p>
          </div>
          <DeliveryNote className="mt-4" />
          <p className="mt-4 text-small text-umber">
            <Link href="/shipping-returns" className="underline underline-offset-4">{checkout.replacement}</Link>
          </p>
          </>}
          {recoveryUrl && (
            <div className="mt-2 text-small">
              <button type="button" className="min-h-11 underline underline-offset-4" onClick={copyRecoveryLink}>
                {copied ? art.copied : art.copy_link}
              </button>
              <p className="text-umber">Open this link in the same browser on this device.</p>
            </div>
          )}
          {manualCopy && (
            <label className="ph-no-capture block text-small">{art.manual}
              <input className="ph-no-capture block min-h-11 w-full border border-rule p-2" readOnly
                onFocus={(event) => event.target.select()} value={recoveryUrl} />
            </label>
          )}
        </section>}
      </div>
      <div className="purchase-strip sticky bottom-0 z-20 -mx-5 mt-4 border-t border-rule bg-paper px-5 pt-2 text-center lg:mx-0">
        {comparing ? <div className="mx-auto max-w-lg">
          <p className="mb-1 text-small" role="status">{dimensionLabel(width)} is for comparison only.</p>
          <button type="button" className="min-h-12 w-full border border-ink px-3 font-semibold" onClick={() => {
            setWidth(ORDER_WIDTH);
            heading.current?.focus();
          }}>
            Return to 12 × 16″
          </button>
        </div> : <div className="mx-auto max-w-lg">
          <p className="mb-1 text-small" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{total} · </span>
            {digitalOnly ? "Digital file only · No frame or shipping" : `${quote.frameCount} × ${getFrame(frame).name}, 12 × 16″${digitalBump ? " + digital file" : ""}`}
          </p>
          {error && <p className="mb-2 text-error" role="alert">{error}</p>}
          <button type="button" aria-describedby="order-ai"
            className="min-h-12 w-full rounded-ui bg-ink px-3 font-semibold text-paper tabular-nums hover:bg-ink-hover disabled:opacity-70"
            onClick={order} disabled={!canOrderPreview(width, imageState, locked)}>
            {preview.paid ? (showCollections ? checkout.test.receipt : "Order confirmed") : ordering ? "Opening checkout…" : fillCopy(checkout.pay_button, { TOTAL: total })}
          </button>
          <p className="mt-1 text-small leading-5 text-umber" id="order-ai">
            {localPreview ? checkout.test.preview : <>{stripe && checkout.under_button[0] + " · "}{checkout.under_button[2]}</>}
          </p>
        </div>}
      </div>
      <ExitIntentOffer
        enabled={!locked && !comparing && !digitalOnly && preview.status === "ready" && imageState === "ready"}
        onAccept={() => {
          if (!locked && !comparing) {
            setRoom(false);
            setProduct(previous => previewChoice(previous, { digitalOnly: true }));
          }
        }}
      />
    </div>
  );
}
