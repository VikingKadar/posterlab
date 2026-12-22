"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { copy, fillCopy } from "@/lib/copy";
import { downscaleImageFile } from "@/lib/client-resize";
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

  async function acceptFile(candidate: File | undefined) {
    setError(null);
    if (!candidate) return;
    if (!ACCEPTED_MIME.test(candidate.type) && !ACCEPTED_EXTENSION.test(candidate.name)) {
      setError(fillCopy(copy.create.upload.formats, { MAX_UPLOAD_MB: maxUploadMb }));
      setFile(null);
      return;
    }
    if (candidate.size > maxUploadMb * 1024 * 1024) {
      // Try a client-side downscale for browser-decodable images before rejecting.
      const resized = await downscaleImageFile(candidate);
      if (resized && resized.size <= maxUploadMb * 1024 * 1024) {
        const name = candidate.name.replace(/\.[^.]+$/, "") + ".jpg";
        setFile(new File([resized], name, { type: "image/jpeg" }));
        return;
      }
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
    void acceptFile(event.dataTransfer.files?.[0]);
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
      setError(copy.create.upload.dropzone);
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

  const noPreviewsLeft = previewsLeft <= 0;

  return (
    <form className="space-y-7" onSubmit={onSubmit}>
      <section aria-labelledby="style-heading">
        <h2 id="style-heading" className="font-serif text-h2">
          {copy.create.style_step_title}
        </h2>
        <fieldset className="mt-4 grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">Choose a style</legend>
          {styles.map((style) => {
            const selectedCard = style.id === styleId;
            return (
              <label
                key={style.id}
                className={`cursor-pointer border bg-white p-4 transition-colors has-checked:border-ink has-checked:ring-1 has-checked:ring-ink ${
                  selectedCard ? "border-ink ring-1 ring-ink" : "border-rule hover:border-ink"
                }`}
              >
                <input
                  type="radio"
                  name="style"
                  value={style.id}
                  checked={selectedCard}
                  onChange={() => chooseStyle(style.id)}
                  className="sr-only"
                />
                <div
                  className="mb-3 h-16"
                  aria-hidden="true"
                  style={{ background: `linear-gradient(140deg, ${style.swatch.from}, ${style.swatch.to})` }}
                />
                <span className="block font-semibold">{style.name}</span>
                <span className="mt-1 block text-small text-umber">{style.tagline}</span>
              </label>
            );
          })}
        </fieldset>
      </section>

      <section id="upload" aria-labelledby="upload-heading" className="scroll-mt-16">
        <p className="text-small text-umber">
          {fillCopy(copy.create.upload.previews_left, { PREVIEWS_LEFT: previewsLeft })}
        </p>
        <h2 id="upload-heading" className="mt-2 font-serif text-h2">
          {copy.create.upload.title}
        </h2>

        {budgetBlocked ? (
          <DemandFallback source="preview_create" />
        ) : (
          <>
            <div
              className={`mt-4 flex cursor-pointer flex-col items-center gap-1 rounded-ui border border-dashed bg-white px-5 py-7 text-center ${
                dragging ? "border-burgundy" : file ? "border-ink" : "border-ink/30"
              }`}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <p className="font-semibold">{file ? file.name : copy.create.upload.dropzone}</p>
              <p className="text-small text-umber">{fillCopy(copy.create.upload.formats, { MAX_UPLOAD_MB: maxUploadMb })}</p>
              <button
                className="mt-2 inline-flex min-h-11 items-center rounded-ui border border-ink px-4 font-medium text-ink"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  inputRef.current?.click();
                }}
              >
                {file ? "Choose another photo" : copy.create.upload.button}
              </button>
              <input
                ref={inputRef}
                className="sr-only"
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onClick={(event) => {
                  event.stopPropagation();
                  notePhotoStarted("picker");
                }}
                onChange={(event) => void acceptFile(event.target.files?.[0])}
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <article className="rounded-ui border border-rule bg-white p-4">
                <h3 className="font-semibold">{copy.create.upload.best_results_title}</h3>
                <ul className="mt-2 list-disc pl-5 text-small text-umber">
                  {copy.create.upload.best_results.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
              <article className="rounded-ui border border-rule bg-white p-4">
                <h3 className="font-semibold">{copy.create.upload.avoid_title}</h3>
                <ul className="mt-2 list-disc pl-5 text-small text-umber">
                  {copy.create.upload.avoid.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            </div>

            <p className="mt-4 text-small text-umber">{copy.create.upload.privacy_promise}</p>

            {turnstileSiteKey ? (
              <div className="mt-4 min-h-[68px]">
                <div className="cf-turnstile" data-sitekey={turnstileSiteKey} data-theme="light" />
              </div>
            ) : null}

            {error ? (
              <p className="mt-4 rounded-ui bg-white p-3 text-error" role="alert">
                {error}
              </p>
            ) : null}

            {noPreviewsLeft ? (
              <div className="mt-4 rounded-ui border-l-4 border-burgundy bg-linen p-3" role="status">
                <p>{copy.create.preview.title}</p>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col gap-2 text-center">
              <button
                className="min-h-14 w-full rounded-ui bg-ink text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover disabled:opacity-70"
                type="submit"
                disabled={submitting || noPreviewsLeft || !styleId || !file}
              >
                {submitting ? "Starting your preview…" : copy.hero.cta_primary}
              </button>
              <p className="text-small text-umber">{copy.hero.cta_microcopy}</p>
            </div>
          </>
        )}
        {budgetBlocked && error ? (
          <p className="mt-4 rounded-ui bg-white p-3 text-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </form>
  );
}
