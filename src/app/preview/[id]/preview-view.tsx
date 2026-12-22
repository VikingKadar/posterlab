"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AiDisclosure } from "@/components/ai-disclosure";
import { DemandFallback } from "@/components/demand-fallback";
import { copy, fillCopy } from "@/lib/copy";
import { formatUsd, FRAME_OPTIONS, quoteOrder, type FrameId, type PackId } from "@/lib/product";
import { fireMetaPixelForEvent, getAttribution, trackBrowserEvent } from "@/lib/tracking-client";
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

export function PreviewView({ initial, recoveryUrl, recoveryInvalid }: { initial: PublicPreview; recoveryUrl: string; recoveryInvalid: boolean }) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [frame, setFrame] = useState<FrameId>(initial.orderSelection?.frame ?? "black");
  const [pack, setPack] = useState<PackId>(initial.orderSelection?.pack ?? "single");
  const [digitalBump, setDigitalBump] = useState(initial.orderSelection?.digitalBump ?? false);
  const [loadingPhase, setLoadingPhase] = useState(0);
  const trackedGenerated = useRef(false);
  const quote = useMemo(
    () => quoteOrder({ frame, pack, digitalBump }, preview.styleName),
    [frame, pack, digitalBump, preview.styleName],
  );

  async function copyRecoveryLink() {
    try {
      await navigator.clipboard.writeText(recoveryUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable (permissions) — leave the button unchanged
    }
  }

  useEffect(() => {
    if (preview.status === "ready" || preview.status === "failed") return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/previews/${preview.id}`, { cache: "no-store" });
        if (!response.ok) return;
        const next = (await response.json()) as PublicPreview;
        setPreview(next);
      } catch {
        // Keep polling; a transient network error should not lose the loading screen.
      }
    }, 1400);
    return () => window.clearInterval(timer);
  }, [preview.id, preview.status]);

  useEffect(() => {
    if (preview.status !== "ready" || !preview.hasPreview) return;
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
  }, [preview.status, preview.hasPreview, preview.id, preview.styleId, preview.previewNum, preview.loadTimeMs]);

  useEffect(() => {
    if (preview.status === "ready" || preview.status === "failed") return;
    const timer = window.setInterval(() => {
      setLoadingPhase((phase) => (phase + 1) % copy.create.loading.timeline.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [preview.status]);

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
          attribution: getAttribution(),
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

  const working = preview.status === "queued" || preview.status === "processing";

  if (working) {
    const step = copy.create.loading.timeline[loadingPhase] ?? copy.create.loading.timeline[0]!;
    return (
      <div className="mx-auto max-w-3xl px-5 py-8" aria-live="polite">
        <h1 className="font-serif text-h1 text-balance">{step.title}</h1>
        <p className="mt-2 text-umber">{step.body}</p>
        <div className="mx-auto mt-6 max-w-[280px]">
          <div className="frame" data-frame={frame}>
            <div className="moulding">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/hero-royal.jpg" alt="" className="opacity-90" />
            </div>
          </div>
        </div>
        <p className="mt-6 text-small text-umber">{copy.create.loading.footer}</p>
      </div>
    );
  }

  if (preview.status === "failed") {
    const budget = preview.errorCode === "AI_BUDGET_EXCEEDED";
    return (
      <div className="mx-auto max-w-xl px-5 py-10">
        <h1 className="font-serif text-h1 text-balance">The preview did not finish.</h1>
        {budget ? (
          <DemandFallback source="preview_generation" />
        ) : (
          <>
            <p className="mt-4 rounded-ui bg-white p-3 text-error" role="alert">
              {preview.error || "Something went wrong while making the image."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                className="min-h-12 rounded-ui bg-ink px-5 font-semibold text-paper disabled:opacity-70"
                type="button"
                onClick={retry}
                disabled={retrying}
              >
                {retrying ? "Trying again…" : "Try again"}
              </button>
              <Link className="inline-flex min-h-12 items-center rounded-ui border border-ink px-5 font-medium text-ink" href="/create">
                Start over
              </Link>
            </div>
          </>
        )}
        {error ? (
          <p className="mt-4 rounded-ui bg-white p-3 text-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="font-serif text-h1 text-balance">{copy.create.preview.title}</h1>
      <p className="mt-1 text-small text-umber">
        {fillCopy(copy.create.preview.subtitle, { STYLE_NAME: preview.styleName })}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <section aria-label="Your framed preview">
          <div className="frame" data-frame={frame === "oak" ? "natural_oak" : "black"}>
            <div className="moulding">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="ph-no-capture"
                alt={`Watermarked low-resolution preview of your ${preview.styleName} portrait in a ${frame === "black" ? "black" : "natural oak"} frame`}
                src={`/api/previews/${preview.id}/image`}
              />
            </div>
          </div>
          <fieldset className="mt-5">
            <legend className="font-semibold">{copy.create.preview.frame_label}</legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {FRAME_OPTIONS.map((option) => {
                const active = option.id === frame;
                return (
                  <label
                    key={option.id}
                    className={`cursor-pointer rounded-ui border bg-white px-4 py-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink ${
                      active ? "border-ink ring-1 ring-ink" : "border-rule"
                    }`}
                  >
                    <input
                      type="radio"
                      name="frame"
                      checked={active}
                      onChange={() => changeFrame(option.id)}
                      className="sr-only"
                    />
                    <span className="block font-semibold">{option.name}</span>
                    <span className="block text-small text-umber">{option.description}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </section>

        <section aria-label="Choose and order">
          <h2 className="font-serif text-h2">{copy.create.checkout.title}</h2>

          <fieldset className="mt-4 space-y-3">
            <legend className="sr-only">How many portraits?</legend>
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-ui border bg-white px-4 py-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink ${
                pack === "single" ? "border-ink ring-1 ring-ink" : "border-rule"
              }`}
            >
              <input type="radio" name="pack" checked={pack === "single"} onChange={() => changePack("single")} className="size-5 accent-ink" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{copy.create.checkout.options.single.title}</span>
                <span className="block text-small text-umber">{copy.create.checkout.options.single.body}</span>
              </span>
              <span className="font-serif text-[22px] font-medium tabular-nums">{copy.create.checkout.options.single.price}</span>
            </label>
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-ui border bg-white px-4 py-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink ${
                pack === "two_pack" ? "border-ink ring-1 ring-ink" : "border-rule"
              }`}
            >
              <input type="radio" name="pack" checked={pack === "two_pack"} onChange={() => changePack("two_pack")} className="size-5 accent-ink" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{copy.create.checkout.options.two_pack.title}</span>
                <span className="block text-small text-umber">{copy.create.checkout.options.two_pack.body}</span>
              </span>
              <span className="font-serif text-[22px] font-medium tabular-nums">{copy.create.checkout.options.two_pack.price}</span>
            </label>
          </fieldset>

          <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-ui border border-rule bg-white px-4 py-3">
            <input
              type="checkbox"
              checked={digitalBump}
              onChange={(event) => changeDigital(event.target.checked)}
              className="size-5 accent-ink"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{copy.create.checkout.bump_digital.label}</span>
              <span className="block text-small text-umber">{copy.create.checkout.bump_digital.body}</span>
            </span>
            <span className="font-medium tabular-nums">{copy.create.checkout.bump_digital.price}</span>
          </label>

          <dl className="mt-4 border-t border-rule">
            <div className="flex justify-between gap-4 border-b border-rule py-2 text-small">
              <dt className="text-umber">{copy.create.checkout.summary.shipping_label}</dt>
              <dd>{copy.create.checkout.summary.shipping_value}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2">
              <dt className="font-semibold">Total</dt>
              <dd className="font-serif text-price font-medium tabular-nums">{formatUsd(quote.amountCents)}</dd>
            </div>
          </dl>

          <button
            className="mt-4 min-h-14 w-full rounded-ui bg-ink text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover disabled:opacity-70"
            type="button"
            onClick={order}
            disabled={ordering || preview.paid}
          >
            {ordering
              ? "Opening secure checkout…"
              : `${pack === "two_pack" ? "Frame them both" : "Frame it"} for ${formatUsd(quote.amountCents)}`}
          </button>
          <p className="mt-2 text-small text-umber">{copy.create.checkout.ship_to_note}</p>
          <AiDisclosure className="mt-2" />

          {error ? (
            <p className="mt-4 rounded-ui bg-white p-3 text-error" role="alert">
              {error}
            </p>
          ) : null}

          <button
            className="mt-4 inline-flex min-h-11 items-center rounded-ui border border-ink px-4 text-small font-medium text-ink"
            type="button"
            onClick={copyRecoveryLink}
          >
            {copied ? "Link copied" : "Copy link to return later (valid 72h)"}
          </button>
          {recoveryInvalid ? (
            <p className="mt-2 text-small text-error" role="alert">
              This recovery link has expired or is invalid.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
