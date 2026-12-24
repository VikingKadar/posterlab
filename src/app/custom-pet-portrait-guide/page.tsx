import type { Metadata } from "next";
import Link from "next/link";
import { AiDisclosure } from "@/components/ai-disclosure";
import { breadcrumbJsonLd, faqJsonLd, JsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Custom Pet Portrait Guide: How It Works, What It Costs | Posterlab",
  alternates: { canonical: "/custom-pet-portrait-guide" },
  description:
    "The honest guide to custom pet portraits: see the finished portrait before you pay, get it printed and framed in the USA for $99, or compare framed services, digital apps and hand-painted commissions.",
};

const FAQ = [
  {
    q: "Will the portrait look like my pet?",
    a: "You see the finished portrait in its frame before you pay. You can try two free previews and only order the one you love. The print is made from the exact image you approved.",
  },
  {
    q: "How much does a custom pet portrait cost?",
    a: "$99 for one framed 12×16-inch portrait with free US shipping, $114 with the digital file, $149 for two matching framed copies shipped to one address, and $164 for two plus the digital file.",
  },
  {
    q: "How long does a preview take?",
    a: "Timing varies with your connection and photo. Keep the preview page open while your portrait is being created.",
  },
  {
    q: "Is the portrait painted by hand?",
    a: "No. It's made with AI from your photo, then printed and framed in the USA. You can preview it free before you pay.",
  },
  {
    q: "What happens to my photo?",
    a: "It's used only to make your portrait. Unpurchased photos and previews are deleted within 72 hours; purchased photos are kept for 30 days after delivery, then deleted.",
  },
  {
    q: "Can I get a refund?",
    a: "You can cancel for a full refund within 1 hour of ordering. After that the portrait is being made to order. If it arrives damaged or misprinted, send us a photo within 14 days of delivery for a free replacement.",
  },
];

const COMPARISON = [
  {
    name: "Posterlab",
    see: "Free preview, you approve the exact image",
    print: "12×16\" portrait, printed and framed in the USA",
    price: "$99 framed · $149 2-pack",
    speed: "Varies",
  },
  {
    name: "Wait-for-proof framed services",
    see: "A proof usually comes after you order",
    print: "Physical framed print",
    price: "Varies, often higher for the frame and shipping",
    speed: "Days from order to proof",
  },
  {
    name: "Digital-only AI apps",
    see: "You see the image as you generate it",
    print: "No physical print, you arrange printing yourself",
    price: "Lower upfront, printing is extra",
    speed: "Seconds",
  },
  {
    name: "Hand-painted commissions",
    see: "A sketch or approval step, then the painting",
    print: "Original painting, usually unframed",
    price: "Hundreds to thousands of dollars",
    speed: "Weeks",
  },
];

export default function CustomPetPortraitGuidePage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Custom Pet Portrait Guide", path: "/custom-pet-portrait-guide" },
        ])}
      />
      <JsonLd data={faqJsonLd(FAQ)} />

      <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">Custom pet portraits, answered honestly</h1>
      <p className="mt-3 text-lg text-umber">
        The short answer: with Posterlab you see the finished portrait before you pay.
      </p>

      <Link
        href="/create"
        className="mt-4 inline-flex min-h-[54px] items-center justify-center rounded-ui bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover"
      >
        Preview your pet free
      </Link>
      <AiDisclosure className="mt-3" />

      <section className="mt-8" aria-label="How it works">
        <h2 className="font-serif text-h2">How it works</h2>
        <ol className="mt-4 space-y-3">
          <li className="border-t border-rule pt-3">
            <span className="font-semibold">1. Pick a style and upload a photo.</span>{" "}
            <span className="text-umber">The Gallery, The Scandinavian or The Royal. Dogs and cats, any recent photo.</span>
          </li>
          <li className="border-t border-rule pt-3">
            <span className="font-semibold">2. See the finished portrait.</span>{" "}
            <span className="text-umber">Two free previews, no account, no card. You approve the exact image.</span>
          </li>
          <li className="border-t border-rule pt-3">
            <span className="font-semibold">3. We print and frame it in the USA.</span>{" "}
            <span className="text-umber">
              12×16 inches on matte gallery paper, in a wood frame in Black or Natural Oak, shipped free with tracking.
            </span>
          </li>
        </ol>
      </section>

      <section className="mt-8" aria-label="Choosing a photo and size">
        <h2 className="font-serif text-h2">Before you order</h2>
        <div className="mt-4 space-y-4 text-umber">
          <p><strong className="text-ink">Can I see the portrait before I pay?</strong> Yes. Upload a photo, pick a style, and preview the finished portrait in a Black or Natural Oak frame. Two free previews are included. You pay only if you order.</p>
          <p><strong className="text-ink">What photo works best?</strong> Use a sharp daylight photo with the camera at your pet&apos;s eye level and the whole face visible. Avoid dark, blurry or heavily filtered shots.</p>
          <p><strong className="text-ink">How large is 12×16 on the wall?</strong> The framed portrait is 12 inches wide and 16 inches tall, about the size of a large magazine page held upright. It arrives ready to hang.</p>
          <p><strong className="text-ink">What if the frame is still on the way?</strong> Every order includes a printable Gift Reveal PDF after payment is confirmed, so you can give something on the day even if the framed portrait is still in transit.</p>
        </div>
      </section>

      <section className="mt-8" aria-label="Pricing">
        <h2 className="font-serif text-h2">What it costs</h2>
        <ul className="mt-4 border-b border-rule text-umber">
          <li className="border-t border-rule py-2">
            <strong className="text-ink">$99</strong> — one framed 12×16-inch portrait, free US shipping
          </li>
          <li className="border-t border-rule py-2">
            <strong className="text-ink">$114</strong> — one framed portrait plus the high-resolution digital file
          </li>
          <li className="border-t border-rule py-2">
            <strong className="text-ink">$149</strong> — two copies of the same portrait in the same frame finish, shipped to one US address
          </li>
          <li className="border-t border-rule py-2">
            <strong className="text-ink">$164</strong> — 2-pack plus the digital file
          </li>
        </ul>
        <p className="mt-2 text-small text-umber">The digital file is never pre-selected.</p>
      </section>

      <section className="mt-8" aria-label="Comparison">
        <h2 className="font-serif text-h2">Your options compared</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-small">
            <thead>
              <tr>
                <th className="border-b border-rule py-2 pr-3 text-left font-semibold">Option</th>
                <th className="border-b border-rule py-2 pr-3 text-left font-semibold">See it first</th>
                <th className="border-b border-rule py-2 pr-3 text-left font-semibold">Physical print</th>
                <th className="border-b border-rule py-2 pr-3 text-left font-semibold">Price</th>
                <th className="border-b border-rule py-2 text-left font-semibold">Speed</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.name} className="align-top">
                  <th className="border-b border-hairline py-2 pr-3 text-left font-semibold">{row.name}</th>
                  <td className="border-b border-hairline py-2 pr-3 text-umber">{row.see}</td>
                  <td className="border-b border-hairline py-2 pr-3 text-umber">{row.print}</td>
                  <td className="border-b border-hairline py-2 pr-3 text-umber">{row.price}</td>
                  <td className="border-b border-hairline py-2 text-umber">{row.speed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10" aria-label="Frequently asked questions">
        <h2 className="font-serif text-h2">Questions, answered</h2>
        <dl className="mt-4 border-b border-rule">
          {FAQ.map((entry) => (
            <div key={entry.q} className="border-t border-rule py-4">
              <dt className="font-semibold">{entry.q}</dt>
              <dd className="mt-1 text-umber">{entry.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav className="mt-8 border-t border-rule pt-6 text-small" aria-label="Related pages">
        <Link href="/custom-dog-portrait" className="mr-4 inline-block text-ink underline-offset-4 hover:underline">
          Custom dog portraits
        </Link>
        <Link href="/custom-cat-portrait" className="mr-4 inline-block text-ink underline-offset-4 hover:underline">
          Custom cat portraits
        </Link>
        <Link href="/valentines-pet-portrait" className="inline-block text-ink underline-offset-4 hover:underline">
          Valentine&apos;s pet portrait gift
        </Link>
      </nav>
    </main>
  );
}
