"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { copy, fillCopy, previewCount } from "@/lib/copy";
import { preparePhoto } from "@/lib/client-resize";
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

export function CreateForm({
  offerSlug,
  styles,
  initialStyleId,
  previewsLeft: initialPreviewsLeft,
  turnstileSiteKey,
  maxUploadMb,
}: {
  offerSlug?: string;
  styles: PublicStyle[];
  initialStyleId: StyleId | null;
  previewsLeft: number | null;
  turnstileSiteKey: string;
  maxUploadMb: number;
}) {
  const router = useRouter();
  const [styleId, setStyleId] = useState<StyleId | "">(initialStyleId ?? "");
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof preparePhoto>>>(null);
  const [preparing, setPreparing] = useState(false);
  const attempt = useRef(0);
  const upload = copy.create.upload;
  const file = photo?.file;
  const [previewsLeft, setPreviewsLeft] = useState(initialPreviewsLeft);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [budgetBlocked, setBudgetBlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const preselectedTracked = useRef(false);

  useEffect(() => {
    if (!turnstileSiteKey) return;
    if (document.querySelector("script[data-turnstile]")) {
      const service = (window as Window & { turnstile?: { render: (node: Element) => void } }).turnstile;
      const container = document.querySelector(".cf-turnstile");
      if (service && container && !container.childElementCount) service.render(container);
      return;
    }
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
  }, [initialStyleId, styles]);

  useEffect(() => () => {
    if (photo?.thumbnail) URL.revokeObjectURL(photo.thumbnail);
  }, [photo]);

  useEffect(() => () => { attempt.current++; }, []);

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
    if (!candidate || submitting) return;
    const id = ++attempt.current;
    setError(null);
    setPhoto(null);
    setPreparing(true);
    const result = await preparePhoto(candidate, maxUploadMb * 1024 * 1024).catch(() => null);
    if (attempt.current !== id) {
      if (result?.thumbnail) URL.revokeObjectURL(result.thumbnail);
      return;
    }
    setPreparing(false);
    if (!result) setError(upload.prepare_error);
    setPhoto(result);
  }

  function onDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    notePhotoStarted("drop");
    void acceptFile(event.dataTransfer.files?.[0]);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (preparing || submitting || previewsLeft === 0 || budgetBlocked) return;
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
      router.push(`/preview/${payload.id}` + (offerSlug ? "?offer=" + offerSlug : ""));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start a preview.");
      setSubmitting(false);
      // A token may have been consumed before upload validation failed.
      const service = (window as Window & { turnstile?: { reset: () => void } }).turnstile;
      if (turnstileSiteKey && service) service.reset();
    }
  }

  return (
    <form className="mt-3 space-y-3 md:mt-6 md:space-y-6" onSubmit={onSubmit}>
      <fieldset disabled={submitting}>
        <legend className="w-full">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-serif text-[1.4rem] leading-tight">{copy.create.style_step_title}</span>
            <span className="text-small text-umber">{copy.create.samples}</span>
          </span>
        </legend>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:gap-4">
          {styles.map((style) => (
            <label key={style.id} className="min-w-0 cursor-pointer text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-burgundy">
              <input type="radio" name="style" value={style.id} className="peer sr-only"
                checked={styleId === style.id} onChange={() => chooseStyle(style.id)} />
              <Image src={"/images/sample-" + style.id + ".webp"} alt="" width={300} height={400}
                priority sizes="(max-width: 640px) 30vw, 196px"
                className="aspect-square w-full object-cover object-[50%_35%] peer-checked:ring-2 peer-checked:ring-burgundy peer-checked:ring-offset-2 sm:aspect-[4/5]" />
              <span className="mt-1.5 block text-small leading-tight [overflow-wrap:anywhere] peer-checked:font-semibold peer-checked:text-burgundy">
                {style.name}
              </span>
            </label>
          ))}
        </div>
        {styleId && <p className="mt-1.5 text-small text-umber" aria-live="polite">{copy.create.style_notes[styleId]}</p>}
      </fieldset>

      <section id="upload" aria-labelledby="upload-heading">
        <h2 id="upload-heading" className="font-serif text-[1.4rem] leading-tight">{upload.title}</h2>
        {budgetBlocked ? <DemandFallback source="preview_create" /> : (
          <>
            <button type="button"
              className={`ph-no-capture mt-2 flex min-h-14 w-full items-center justify-center gap-3 rounded-ui border border-dashed px-3 py-1 font-semibold ${dragging ? "border-burgundy bg-linen" : "border-umber bg-white"}`}
              disabled={submitting || previewsLeft === 0}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)} onDrop={onDrop}
              aria-describedby="photo-formats"
            >
              {photo?.thumbnail && (
                // This is a private local object URL, never sent through the image optimizer.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="ph-no-capture size-12 object-contain" src={photo.thumbnail} alt="" />
              )}
              <span aria-live="polite">
                {preparing ? upload.preparing : file ? upload.selected : upload.button}
              </span>
            </button>
            <input ref={inputRef} className="ph-no-capture hidden" type="file" name="photo"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              onClick={() => notePhotoStarted("picker")}
              onChange={(event) => {
                void acceptFile(event.target.files?.[0]);
                event.target.value = "";
              }} />
            {photo && !photo.thumbnail && <p className="text-small text-umber">{upload.heic_note}</p>}
            {turnstileSiteKey && (
              <div className="cf-turnstile mt-2" data-sitekey={turnstileSiteKey} data-theme="light" data-size="flexible" />
            )}
            {error && <p className="mt-2 text-error" role="alert">{error}</p>}
            <button type="submit" aria-describedby="create-ai"
              className="mt-3 min-h-12 w-full rounded-ui bg-ink px-3 font-semibold text-paper hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-70"
              disabled={submitting || preparing || previewsLeft === 0 || !styleId || !file}>
              {submitting ? upload.starting : upload.submit}
            </button>
            <p id="create-ai" className="mt-1 text-center text-small leading-5 text-umber">{upload.reassurance}</p>
            <p className="mt-1 text-center text-small font-medium" role="status">{previewCount(previewsLeft)}</p>
            <p id="photo-formats" className="mt-4 text-small leading-5 text-umber">
              {fillCopy(upload.formats, { MAX_UPLOAD_MB: maxUploadMb })}
            </p>
            <p className="mt-1 text-small text-umber">{upload.dropzone}</p>
            <details className="mt-2 border-t border-rule text-small text-umber">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">{upload.best_results_title}</summary>
              <ul className="list-disc pl-5">
                {upload.best_results.map((item) => <li key={item}>{item}</li>)}
                {upload.avoid.map((item) => <li key={item}>{upload.avoid_title} {item.toLowerCase()}</li>)}
              </ul>
            </details>
          </>
        )}
      </section>
    </form>
  );
}
