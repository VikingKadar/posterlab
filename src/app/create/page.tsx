import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CreateForm } from "@/app/create/create-form";
import { copy } from "@/lib/copy";
import { MAX_UPLOAD_MB } from "@/lib/uploads";
import { countPreviewsUsedBySession, previewsLeftFor } from "@/lib/jobs";
import { PRODUCT } from "@/lib/product";
import { SESSION_COOKIE } from "@/lib/session";
import { isStyleId, publicStyles } from "@/lib/styles";

export const metadata: Metadata = { title: "Preview Your Pet Free" };

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ style?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawStyle = Array.isArray(params.style) ? params.style[0] : params.style;
  const initialStyleId = isStyleId(rawStyle) ? rawStyle : null;
  const styles = publicStyles();

  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  let previewsLeft: number = PRODUCT.previewsPerVisitor;
  if (sessionId && /^[a-f0-9]{32}$/.test(sessionId)) {
    previewsLeft = previewsLeftFor(sessionId, await countPreviewsUsedBySession(sessionId));
  }

  return (
    <main className="page funnel-page">
      <div className="wrap funnel-head">
        <p className="eyebrow">Valentine&apos;s Day Gift · Printed &amp; Framed in the USA</p>
        <div className="funnel-head-row">
          <div>
            <h1>{copy.hero.cta_primary}</h1>
            <p className="lede">{copy.upload.title}</p>
          </div>
          <div className="funnel-price">
            <strong>{copy.hero.price_anchor}</strong>
            <span>{copy.hero.cta_microcopy}</span>
          </div>
        </div>
        <ol className="flow-steps" aria-label="Four steps">
          <li className={initialStyleId ? "is-complete" : "is-current"}>1 · Style</li>
          <li className={initialStyleId ? "is-current" : ""}>2 · Photo</li>
          <li>3 · Preview</li>
          <li>4 · Checkout</li>
        </ol>
      </div>
      <div className="wrap">
        <CreateForm
          styles={styles}
          initialStyleId={initialStyleId}
          previewsLeft={previewsLeft}
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
          maxUploadMb={MAX_UPLOAD_MB}
        />
      </div>
    </main>
  );
}
