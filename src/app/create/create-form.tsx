"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { copy, fillCopy } from "@/lib/copy";
import type { StyleId, PublicStyle } from "@/lib/styles";
import { trackBrowserEvent, getVisitorId } from "@/lib/tracking-client";
import { DemandFallback } from "@/components/demand-fallback";

type StartedResponse = {
  id?: string;
  status?: string;
  previewNum?: number;
  upload?: { mimeType: string; converted_heic?: boolean; convertedHeic?: boolean; sizeKb?: number; size_kb?: number };
  error?: string;
  code?: string;
};

const ACCEPTED_EXTENSION = /\.(jpe?g|png|webp|heic|heif)$/i;
const ACCEPTED_MIME = /^image\/(jpeg|png|webp|heic|heif)$/i;

export function CreateForm({
  styles,
  initialStyleId,
  previewsLeft: initialPreviewsLeft,
  turnstileSiteKey,
  maxUploadMb,
}: {
  styles: PublicStyle[];
  initialStyleId: StyleId | null;
  previewsLeft: number;
  turnstileSiteKey: string;
  maxUploadMb: number;
}) {
  const router = useRouter();
  const [styleId, setStyleId] = useState<StyleId | "">(initialStyleId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [previewsLeft, setPreviewsLeft] = useState(initialPreviewsLeft);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [budgetBlocked, setBudgetBlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const preselectedTracked = useRef(false);

  useEffect(() => {
    if (!turnstileSiteKey) return;
    if (document.querySelector("script[data-turnstile]")) return;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = "true";
    document.body.appendChild(script);
  }, [turnstileSiteKey]);

  // Ad landing URLs pre-select the style, emit style_selected(preselected:true) and move to upload.
  useEffect(() => {
    if (!initialStyleId || preselectedTracked.current) return;
    preselectedTracked.current = true;
    const style = styles.find((item) => item.id === initialStyleId);
    if (!style) return;
    trackBrowserEvent("style_selected", { style: style.id, preselected: true });
    const timer = window.setTimeout(() => {
      document.getElementById("upload")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [initialStyleId, styles]);

  function chooseStyle(next: StyleId) {
    if (next === styleId) return;
    setStyleId(next);
    setError(null);
    trackBrowserEvent("style_selected", { style: next, preselected: false });
  }

  function notePhotoStarted(source: string) {
    trackBrowserEvent("photo_upload_started", { source });
  }

  function acceptFile(candidate: File | undefined) {
    setError(null);
    if (!candidate) return;
    if (!ACCEPTED_MIME.test(candidate.type) && !ACCEPTED_EXTENSION.test(candidate.name)) {
      setError(fillCopy(copy.upload.formats, { MAX_UPLOAD_MB: maxUploadMb }));
      setFile(null);
      return;
    }
    if (candidate.size > maxUploadMb * 1024 * 1024) {
      setError(`Photos need to be ${maxUploadMb} MB or smaller.`);
      setFile(null);
      return;
    }
    setFile(candidate);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    notePhotoStarted("drop");
    acceptFile(event.dataTransfer.files?.[0]);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = event.currentTarget;
    if (!styleId) {
      setError(copy.styles.section_subtitle);
      return;
    }
    if (!file) {
      setError(copy.upload.dropzone);
      return;
    }
    const data = new FormData(form);
    data.set("photo", file);
    data.set("styleId", styleId);
    data.set("visitorId", getVisitorId());
    const token = data.get("cf-turnstile-response");
    if (typeof token === "string" && token) data.set("turnstileToken", token);
    setSubmitting(true);
    try {
      const response = await fetch("/api/previews", { method: "POST", body: data });
      const payload = (await response.json()) as StartedResponse;
      if (!response.ok || !payload.id) {
        if (payload.code === "AI_BUDGET_EXCEEDED") setBudgetBlocked(true);
        if (payload.code === "PREVIEW_LIMIT" || payload.code === "PREVIEW_NETWORK_LIMIT") setPreviewsLeft(0);
        throw new Error(payload.error || "Could not start a preview.");
      }
      const upload = payload.upload;
      trackBrowserEvent("photo_uploaded", {
        mime_type: upload?.mimeType ?? "image/jpeg",
        converted_heic: Boolean(upload?.convertedHeic ?? upload?.converted_heic),
        size_kb: upload?.sizeKb ?? upload?.size_kb ?? Math.round(file.size / 1024),
      });
      router.push(`/preview/${payload.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start a preview.");
      setSubmitting(false);
    }
  }

  const selected = styles.find((style) => style.id === styleId);
  const noPreviewsLeft = previewsLeft <= 0;

  return (
    <form className="funnel-form" onSubmit={onSubmit}>
      <section className="funnel-step" aria-labelledby="style-heading">
        <div className="step-kicker">
          <span>Step 1</span> · Choose a style
        </div>
        <h2 id="style-heading">{copy.styles.section_title}</h2>
        <p className="lede">{copy.styles.section_subtitle}</p>
        <fieldset className="style-picker">
          <legend className="sr-only">Choose a style</legend>
          {styles.map((style, index) => {
            const selectedCard = style.id === styleId;
            return (
              <label
                key={style.id}
                className={`style-card style-card--${style.id}${selectedCard ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="style"
                  value={style.id}
                  checked={selectedCard}
                  onChange={() => chooseStyle(style.id)}
                />
                <div
                  className="style-art"
                  style={{
                    ["--swatch-from" as string]: style.swatch.from,
                    ["--swatch-to" as string]: style.swatch.to,
                    ["--swatch-accent" as string]: style.swatch.accent,
                  }}
                  aria-hidden="true"
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </div>
                <div className="style-card-body">
                  <h3>{style.name}</h3>
                  <p className="style-tagline">{style.tagline}</p>
                  <p>{style.description}</p>
                </div>
                <span className="select-pill" aria-hidden="true">
                  {selectedCard ? "Selected" : "Choose"}
                </span>
              </label>
            );
          })}
        </fieldset>
      </section>

      <section className="funnel-step upload-step" id="upload" aria-labelledby="upload-heading">
        <div className="step-kicker">
          <span>Step 2</span> · Upload a photo
        </div>
        <div className="offer-bar">
          <strong>$99 · Free US Shipping · Printed &amp; Framed in the USA</strong>
          <span>{fillCopy(copy.upload.previews_left, { PREVIEWS_LEFT: previewsLeft })}</span>
        </div>
        <h2 id="upload-heading">{copy.upload.title}</h2>

        {budgetBlocked ? (
          <DemandFallback source="preview_create" />
        ) : (
          <>
            <div
              className={`dropzone${dragging ? " is-dragging" : ""}${file ? " has-file" : ""}`}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <div className="dropzone-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" width="44" height="44" fill="none">
                  <rect x="6" y="10" width="36" height="28" rx="4" stroke="currentColor" strokeWidth="2" />
                  <circle cx="18" cy="21" r="3" stroke="currentColor" strokeWidth="2" />
                  <path d="M10 34l10-9 7 6 5-4 8 7" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
              </div>
              <p className="dropzone-title">{file ? file.name : copy.upload.dropzone}</p>
              <p className="dropzone-formats">
                {fillCopy(copy.upload.formats, { MAX_UPLOAD_MB: maxUploadMb })}
              </p>
              <button
                className="button button-secondary"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  inputRef.current?.click();
                }}
              >
                {file ? "Choose another photo" : copy.upload.button}
              </button>
              <input
                ref={inputRef}
                className="file-input"
                type="file"
                name="photo"
                aria-hidden="true"
                tabIndex={-1}
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onClick={(event) => {
                  event.stopPropagation();
                  notePhotoStarted("picker");
                }}
                onChange={(event) => acceptFile(event.target.files?.[0])}
              />
            </div>

            <div className="photo-guide">
              <article className="guide-card guide-card--good">
                <div className="guide-icon" aria-hidden="true">
                  <span>✓</span>
                </div>
                <div>
                  <h3>{copy.upload.best_results_title}</h3>
                  <ul>
                    {copy.upload.best_results.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </article>
              <article className="guide-card guide-card--avoid">
                <div className="guide-icon" aria-hidden="true">
                  <span>×</span>
                </div>
                <div>
                  <h3>{copy.upload.avoid_title}</h3>
                  <ul>
                    {copy.upload.avoid.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>

            <p className="privacy-note">{copy.upload.privacy_promise}</p>
            {selected ? (
              <p className="selected-summary">
                {fillCopy(copy.checkout.line_item, { STYLE_NAME: selected.name })}
              </p>
            ) : null}

            {turnstileSiteKey ? (
              <div className="turnstile-wrap">
                <div className="cf-turnstile" data-sitekey={turnstileSiteKey} data-theme="light" />
              </div>
            ) : null}

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}

            {noPreviewsLeft ? (
              <div className="limit-box" role="status">
                <p>{copy.preview_result.limit_reached}</p>
              </div>
            ) : null}

            <div className="submit-row">
              <button
                className="button button-lg button-block"
                type="submit"
                disabled={submitting || noPreviewsLeft || !styleId || !file}
              >
                {submitting ? "Starting your preview…" : copy.hero.cta_primary}
              </button>
              <p className="microcopy">{copy.hero.cta_microcopy}</p>
            </div>
          </>
        )}
        {budgetBlocked && error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </form>
  );
}
