import type { Metadata } from "next";
import Link from "next/link";
import { copy } from "@/lib/copy";
import { purchasedRetentionDays, unpurchasedRetentionHours } from "@/lib/env";

export const metadata: Metadata = { title: "Photo retention" };

export default function PrivacyPage() {
  const hours = unpurchasedRetentionHours();
  const days = purchasedRetentionDays();
  return (
    <main className="page privacy-page">
      <div className="wrap prose">
        <p className="eyebrow">Photo retention</p>
        <h1>Your photo is yours. We keep it briefly.</h1>
        <p className="lede">{copy.upload.privacy_promise}</p>
        <h2>If you don&apos;t order</h2>
        <p>
          We store your uploaded photo, the generated original and the watermarked preview only so you can see
          your preview. Unpurchased uploads and previews are deleted automatically {hours} hours after they are
          created (always within 24–72 hours). A daily cleanup job runs at 04:00 UTC; an additional cleanup runs
          whenever a new preview starts.
        </p>
        <h2>If you order</h2>
        <p>
          We keep your photo and the images made from it to print, ship and support your order. They are deleted
          automatically {days} days after the delivery date is recorded by our print partner. Your high-resolution
          file and printable Gift Reveal remain available from your order confirmation link until that cleanup.
        </p>
        <h2>Who processes it</h2>
        <p>
          Preview generation sends your photo and the selected style prompt to Google&apos;s Gemini API (Nano
          Banana 3). After payment the approved preview is sent to Topaz Labs for upscaling, the print file is
          sent to our US print partner Artelo, and payment is processed by Stripe. Preview art in this build is a
          mock placeholder unless a Gemini key is configured. We do not sell photos and we do not publish
          customer reviews or testimonials.
        </p>
        <h2>Analytics</h2>
        <p>
          When analytics keys are configured, we send the eight canonical product events to PostHog and, with
          your browser&apos;s permission settings, Meta Pixel and Meta Conversions API. One shared event ID is
          used for deduplication. We do not use fake reviews, AI-generated reviews or AI-UGC.
        </p>
        <p className="fine-print">
          This is a product note, not a completed legal privacy policy. Terms, refunds and a full privacy policy
          need review before the shop opens.
        </p>
        <p>
          <Link href="/">Back to Posterlab</Link>
        </p>
      </div>
    </main>
  );
}
