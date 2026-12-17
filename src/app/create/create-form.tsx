"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PublicStyle } from "@/lib/styles";

const MAX_BYTES = 10 * 1024 * 1024;

export function CreateForm({
  styles,
  initialStyleId,
  turnstileSiteKey,
}: {
  styles: PublicStyle[];
  initialStyleId: string | null;
  turnstileSiteKey: string;
}) {
  const router = useRouter();
  const [styleId, setStyleId] = useState(initialStyleId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const selected = styles.find((style) => style.id === styleId);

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

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const photo = data.get("photo");
    const photo2 = data.get("photo2");
    if (!styleId) {
      setError("Choose a style.");
      return;
    }
    if (!(photo instanceof File) || photo.size === 0) {
      setError("Upload a photo to continue.");
      return;
    }
    if (photo.size > MAX_BYTES || (photo2 instanceof File && photo2.size > MAX_BYTES)) {
      setError("Photos need to be 10 MB or smaller.");
      return;
    }
    const token = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      "[name='cf-turnstile-response']",
    )?.value;
    if (token) data.set("turnstileToken", token);
    data.set("styleId", styleId);
    setSubmitting(true);
    try {
      const response = await fetch("/api/previews", { method: "POST", body: data });
      const payload = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !payload.id) {
        throw new Error(payload.error || "Could not start a preview.");
      }
      router.push(`/preview/${payload.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start a preview.");
      setSubmitting(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={onSubmit}>
      <fieldset className="style-picker">
        <legend>Choose a style</legend>
        {styles.map((style) => (
          <label className={style.id === styleId ? "style-card is-selected" : "style-card"} key={style.id}>
            <input
              type="radio"
              name="style"
              value={style.id}
              checked={style.id === styleId}
              onChange={() => setStyleId(style.id)}
            />
            <div
              className="swatch"
              style={{
                ["--swatch-from" as string]: style.swatch.from,
                ["--swatch-to" as string]: style.swatch.to,
                ["--swatch-accent" as string]: style.swatch.accent,
              }}
              aria-hidden="true"
            />
            <p className="audience">
              {style.audience}
              {style.id === styleId ? " · Selected" : ""}
            </p>
            <h3>{style.name}</h3>
            <p>{style.summary}</p>
          </label>
        ))}
      </fieldset>

      <label className="field">
        <span>Photo</span>
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
      </label>
      {selected?.acceptsSecondPhoto ? (
        <label className="field">
          <span>Second photo, optional</span>
          <input name="photo2" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
      ) : null}
      <p className="help">{selected?.uploadHint ?? "JPG, PNG, or WebP. Up to 10 MB."}</p>
      <p className="help">
        The preview is watermarked and low resolution. We delete the photo and the generated images
        after 30 days.
      </p>
      {turnstileSiteKey ? <div className="cf-turnstile" data-sitekey={turnstileSiteKey} /> : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button className="button" type="submit" disabled={submitting || !styleId}>
          {submitting ? "Starting the preview…" : "Make my preview"}
        </button>
      </div>
    </form>
  );
}
