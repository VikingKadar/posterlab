import type { Metadata } from "next";
import { CreateForm } from "@/app/create/create-form";
import { publicStyles } from "@/lib/styles";

export const metadata: Metadata = { title: "Create a preview" };

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ style?: string }>;
}) {
  const { style } = await searchParams;
  const styles = publicStyles();
  const initialStyleId = styles.some((item) => item.id === style) ? (style ?? null) : null;
  return (
    <main className="page">
      <div className="wrap">
        <p className="eyebrow">Preview</p>
        <h1>Pick a style and a photo.</h1>
        <p className="lede">
          You will see a watermarked preview before anyone asks you to pay. Full resolution is made
          only after checkout.
        </p>
        <CreateForm
          styles={styles}
          initialStyleId={initialStyleId}
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        />
      </div>
    </main>
  );
}
