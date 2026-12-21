"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicPreview } from "@/lib/types";

export function PreviewView({ initial }: { initial: PublicPreview }) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (preview.status === "ready" || preview.status === "failed") return;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/previews/${preview.id}`, { cache: "no-store" });
      if (!response.ok) return;
      const next = (await response.json()) as PublicPreview;
      setPreview(next);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [preview.id, preview.status]);

  async function order() {
    setOrdering(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previewId: preview.id }),
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) throw new Error(payload.error || "Could not start checkout.");
      window.location.href = payload.url;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start checkout.");
      setOrdering(false);
    }
  }

  async function retry() {
    setRetrying(true);
    setError(null);
    try {
      const response = await fetch(`/api/previews/${preview.id}/retry`, { method: "POST" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Could not retry.");
      setPreview({ ...preview, status: "queued", error: undefined });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not retry.");
    } finally {
      setRetrying(false);
    }
  }

  const working = preview.status === "queued" || preview.status === "processing";

  return (
    <div className="preview-layout">
      <div className="frame">
        <div className="mat">
          {preview.hasPreview && preview.status === "ready" ? (
            // The preview file changes when generation finishes. A plain img avoids the image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="preview-image"
              alt={`Watermarked low-resolution preview of your ${preview.styleName} portrait`}
              src={`/api/previews/${preview.id}/image?variant=preview`}
            />
          ) : (
            <div className="loading-plate" role="status">
              {working ? (
                <>
                  <strong>Painting your preview…</strong>
                  <span>This usually takes under a minute.</span>
                </>
              ) : (
                <strong>Preview unavailable</strong>
              )}
            </div>
          )}
        </div>
      </div>
      <div>
        <p className="eyebrow">{preview.styleName}</p>
        <h1>{working ? "Your preview is on the way." : preview.status === "failed" ? "The preview did not finish." : "Here is the preview."}</h1>
        {preview.status === "ready" ? (
          <>
            <p className="lede">
              This image is watermarked and low resolution. The print file is made after you pay,
              without the watermark, and fitted to 12×16.
            </p>
            <p className="price-note">Framed 12×16 · $89 · US shipping included</p>
            <div className="actions">
              <button className="button" type="button" onClick={order} disabled={ordering}>
                {ordering ? "Opening checkout…" : "Order the framed print · $89"}
              </button>
            </div>
          </>
        ) : null}
        {preview.status === "failed" ? (
          <>
            <p className="alert" role="alert">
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
        ) : null}
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <p className="help">
          We delete this photo and the generated images on {new Date(preview.deleteAfter).toLocaleDateString("en-US")}.
        </p>
      </div>
    </div>
  );
}
