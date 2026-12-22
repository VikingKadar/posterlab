import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CreateForm } from "@/app/create/create-form";
import { copy } from "@/lib/copy";
import { MAX_UPLOAD_MB } from "@/lib/uploads";
import { countPreviewsUsedBySession, previewsLeftFor } from "@/lib/jobs";
import { PRODUCT } from "@/lib/product";
import { SESSION_COOKIE } from "@/lib/session";
import { isStyleId, publicStyles } from "@/lib/styles";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ style?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const style = Array.isArray(params.style) ? params.style[0] : params.style;
  // Style-deep links are entry points for ads, not canonical indexable pages.
  if (style) {
    return { title: "Preview Your Pet Free", robots: { index: false, follow: true }, alternates: { canonical: "/create" } };
  }
  return { title: "Preview Your Pet Free" };
}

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
    <main className="mx-auto max-w-2xl px-5 py-10">
      <div className="mb-8">
        <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">{copy.hero.cta_primary}</h1>
        <p className="mt-2 text-umber">{copy.create.upload.title}</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="font-serif text-price font-medium tabular-nums">$99</span>
          <span className="text-small text-umber">{copy.hero.price_anchor.replace("$99 framed, ", "")}</span>
        </p>
      </div>
      <CreateForm
        styles={styles}
        initialStyleId={initialStyleId}
        previewsLeft={previewsLeft}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        maxUploadMb={MAX_UPLOAD_MB}
      />
    </main>
  );
}
