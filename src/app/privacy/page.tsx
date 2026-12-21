import type { Metadata } from "next";
import { retentionDays } from "@/lib/env";

export const metadata: Metadata = { title: "Photo retention" };

export default function PrivacyPage() {
  const days = retentionDays();
  return (
    <main className="page">
      <div className="wrap prose">
        <p className="eyebrow">Draft note</p>
        <h1>How long we keep photos.</h1>
        <p>
          This is a product note for the foundation build, not a finished privacy policy or legal
          advice. A full policy still has to be written before the shop opens.
        </p>
        <p>
          When you make a preview, we store the photo you upload and the images we generate so we
          can show the preview and, if you pay, make the print file. Those files are deleted{" "}
          {days} days after the preview is created. The deletion runs when someone starts a new
          preview. A separate daily job is not wired up yet, so a quiet shop may keep files until
          the next preview starts.
        </p>
        <p>
          In the default local setup, generation is mocked and the files stay on the machine running
          the app. If a Gemini key is configured, the photo and the style&apos;s fixed prompt are
          sent to Google&apos;s Gemini API to make the image. We do not sell the photos.
        </p>
        <p>
          Card numbers are not stored here. When Stripe is configured, Stripe hosts the payment
          page. The print file is sent to Artelo only after payment, and only as a test order
          unless live printer orders are explicitly turned on. Artelo needs a public URL to download
          that file. That hosting is not set up in this foundation.
        </p>
        <p>We do not publish customer reviews or testimonials.</p>
      </div>
    </main>
  );
}
