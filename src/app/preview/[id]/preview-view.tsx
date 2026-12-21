"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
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

type OfferId = "single" | "digital" | "two_pack";

export function PreviewView({ initial, orderByDate }: { initial: PublicPreview; orderByDate: string }) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [frame, setFrame] = useState<FrameId>(initial.orderSelection?.frame ?? "black");
  const [pack, setPack] = useState<PackId>(initial.orderSelection?.pack ?? "single");
  const [digitalBump, setDigitalBump] = useState(initial.orderSelection?.digitalBump ?? false);
  const [loadingPhase, setLoadingPhase] = useState(0);
  const trackedGenerated = useRef(false);
  const quote = useMemo(() => quoteOrder({ frame, pack, digitalBump }, preview.styleName), [frame, pack, digitalBump, preview.styleName]);
  const offer: OfferId = pack === "two_pack" ? "two_pack" : digitalBump ? "digital" : "single";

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
      setLoadingPhase((phase) => (phase + 1) % copy.loading.status_lines.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [preview.status]);

  function changeFrame(next: FrameId) {
    if (next === frame) return;
    setFrame(next);
    trackBrowserEvent("variant_changed", { frame: next, pack, digital_bump: digitalBump });
  }

  function chooseOffer(next: OfferId) {
    if (next === offer) return;
    const nextPack: PackId = next === "two_pack" ? "two_pack" : "single";
    const nextDigital = next === "digital";
    setPack(nextPack);
    setDigitalBump(nextDigital);
    trackBrowserEvent("variant_changed", { frame, pack: nextPack, digital_bump: nextDigital });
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
      if (
        payload.mode === "stripe" &&
        payload.isNew &&
        payload.eventId &&
        typeof window.fbq === "function"
      ) {
        fireMetaPixelForEvent("checkout_started", payload.eventId, {
          value: payload.valueDollars ?? quote.valueDollars,
          currency: "USD",
          items: payload.items ?? quote.itemNames,
          frame: payload.frame ?? frame,
          pack: payload.pack ?? pack,
          digital_bump: payload.digital_bump ?? digitalBump,
          content_type: "product",
          content_ids: [offer === "two_pack" ? "two_pack" : "framed"],
          num_items: offer === "two_pack" ? 2 : 1,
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
    const statusLines = copy.loading.status_lines.map((line) =>
      fillCopy(line, { STYLE_NAME: preview.styleName }),
    );
    return (
      <div className="loading-screen" aria-live="polite">
        <div className="loading-head">
          <p className="eyebrow">{preview.styleName} · 12×16&quot; · Framed</p>
          <h1>{statusLines[loadingPhase]}</h1>
        </div>
        <div className="loading-grid">
          <div className="loading-portrait-wrap">
            <div className="framed-preview framed-preview--black loading-frame">
              <div className="framed-preview-inner">
                <div className="loading-plate" role="status">
                  <span className="spinner" aria-hidden="true" />
                  <span>Preparing your preview</span>
                </div>
              </div>
            </div>
            <div className="progress-list">
              {statusLines.map((line, index) => (
                <p
                  key={line}
                  className={`progress-line${index === loadingPhase ? " is-active" : ""}${index < loadingPhase ? " is-done" : ""}`}
                >
                  <span className="progress-dot">{index < loadingPhase ? "✓" : String(index + 1).padStart(2, "0")}</span>
                  {line}
                </p>
              ))}
            </div>
          </div>
          <aside className="loading-trust">
            <p className="step-kicker">Step 3 · Preview in progress</p>
            <ul className="quality-list">
              {copy.loading.quality_facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <div className="trust-photos">
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/hero-royal.jpg" alt="Sample framed portrait showing a black frame on a warm wall" />
                <figcaption>Sample frame</figcaption>
              </figure>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/frame-detail-black.webp" alt="Close-up of a black solid wood frame corner" />
                <figcaption>Black detail</figcaption>
              </figure>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/frame-detail-oak.webp" alt="Close-up of a natural oak frame corner" />
                <figcaption>Oak detail</figcaption>
              </figure>
            </div>
            <p className="privacy-note">{copy.upload.privacy_promise}</p>
          </aside>
        </div>
      </div>
    );
  }

  if (preview.status === "failed") {
    const budget = preview.errorCode === "AI_BUDGET_EXCEEDED";
    return (
      <div className="preview-failed">
        <p className="eyebrow">{preview.styleName}</p>
        <h1>The preview did not finish.</h1>
        {budget ? (
          <DemandFallback source="preview_generation" />
        ) : (
          <>
            <p className="form-error" role="alert">
              {preview.error || "Something went wrong while making the image."}
            </p>
            <div className="actions">
              <button className="button" type="button" onClick={retry} disabled={retrying}>
                {retrying ? "Trying again…" : "Try again"}
              </button>
              <Link className="button-secondary" href="/create">
                Start over
              </Link>
            </div>
          </>
        )}
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="preview-experience">
      <div className="preview-head">
        <p className="eyebrow">{copy.preview_result.subtitle.replace("{{STYLE_NAME}}", preview.styleName)}</p>
        <h1>{copy.preview_result.title}</h1>
      </div>

      <div className="preview-layout">
        <section className="preview-stage" aria-label="Your framed preview">
          <div className={`framed-preview framed-preview--${frame}`} data-frame={frame}>
            <div className="framed-preview-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="preview-image"
                alt={`Watermarked low-resolution preview of your ${preview.styleName} portrait in a ${frame === "black" ? "black" : "natural oak"} frame`}
                src={`/api/previews/${preview.id}/image`}
              />
            </div>
          </div>
          <p className="approval-note">{copy.preview_result.approval_note}</p>
        </section>

        <section className="order-panel" aria-label="Choose frame and order">
          <div className="frame-control">
            <p className="field-label">{copy.frame_selector.label}</p>
            <div className="frame-options" role="group" aria-label={copy.frame_selector.label}>
              {FRAME_OPTIONS.map((option) => {
                const optionCopy = copy.frame_selector.options.find((item) => item.id === option.id);
                const active = option.id === frame;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`frame-option${active ? " is-selected" : ""}`}
                    aria-pressed={active}
                    onClick={() => changeFrame(option.id)}
                  >
                    <span className={`frame-swatch frame-swatch--${option.id}`} aria-hidden="true" />
                    <span>
                      <strong>{option.name}</strong>
                      <small>{optionCopy?.description}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="order-builder">
            <p className="step-kicker">Step 4 · Order boosts &amp; checkout</p>
            <h2>{copy.checkout.title}</h2>
            <fieldset className="offer-options">
              <legend className="sr-only">Choose your offer</legend>
              <label className={`offer-card${offer === "single" ? " is-selected" : ""}`}>
                <input type="radio" name="offer" checked={offer === "single"} onChange={() => chooseOffer("single")} />
                <span className="offer-copy">
                  <strong>{copy.checkout.line_item.replace("{{STYLE_NAME}}", preview.styleName)}</strong>
                  <small>{copy.checkout.line_item_price} · {copy.hero.trust_row[2]}</small>
                </span>
                <span className="offer-price">$99</span>
              </label>
              <label className={`offer-card${offer === "digital" ? " is-selected" : ""}`}>
                <input type="radio" name="offer" checked={offer === "digital"} onChange={() => chooseOffer("digital")} />
                <span className="offer-copy">
                  <strong>{copy.checkout.bumps.digital_file.title}</strong>
                  <small>{copy.checkout.bumps.digital_file.body}</small>
                </span>
                <span className="offer-price">{copy.checkout.bumps.digital_file.price}</span>
              </label>
              <label className={`offer-card${offer === "two_pack" ? " is-selected" : ""}`}>
                <input type="radio" name="offer" checked={offer === "two_pack"} onChange={() => chooseOffer("two_pack")} />
                <span className="offer-copy">
                  <strong>{copy.checkout.bumps.two_pack.title}</strong>
                  <small>{copy.checkout.bumps.two_pack.body}</small>
                </span>
                <span className="offer-price">{copy.checkout.bumps.two_pack.price}</span>
              </label>
            </fieldset>

            <dl className="order-summary">
              <div>
                <dt>{copy.checkout.shipping_label}</dt>
                <dd>{copy.checkout.shipping_value}</dd>
              </div>
              <div>
                <dt>{copy.checkout.gift_reveal_label}</dt>
                <dd>{copy.checkout.gift_reveal_value}</dd>
              </div>
              <div className="order-total">
                <dt>Total</dt>
                <dd>{formatUsd(quote.amountCents)}</dd>
              </div>
            </dl>

            <button className="button button-lg button-block" type="button" onClick={order} disabled={ordering || preview.paid}>
              {ordering ? "Opening secure checkout…" : fillCopy(copy.checkout.pay_button, { TOTAL: formatUsd(quote.amountCents) })}
            </button>
            <ul className="under-button">
              {copy.checkout.under_button.map((line) => (
                <li key={line}>{fillCopy(line, { ORDER_BY_DATE: orderByDate })}</li>
              ))}
            </ul>
            <p className="ship-note">{copy.checkout.ship_to_note}</p>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <div className="try-another">
            {preview.previewsLeft > 0 ? (
              <Link className="button-secondary" href={`/create?style=${preview.styleId}`}>
                {copy.preview_result.cta_secondary}
              </Link>
            ) : (
              <p>{copy.preview_result.limit_reached}</p>
            )}
            {preview.previewsLeft > 0 ? (
              <span>{fillCopy(copy.preview_result.cta_secondary_note, { PREVIEWS_LEFT: preview.previewsLeft })}</span>
            ) : null}
          </div>
          <p className="privacy-note">{copy.upload.privacy_promise}</p>
        </section>
      </div>
    </div>
  );
}
