import type { Metadata } from "next";
import { AiDisclosure } from "@/components/ai-disclosure";
import { DeliveryNote } from "@/components/delivery-note";
import { FunnelLink } from "@/components/funnel-link";
import { cutoffSnapshot } from "@/lib/cutoff";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, productJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Valentine's Day Pet Portrait Gift",
  alternates: { canonical: "/valentines-pet-portrait" },
  description:
    "A framed 12×16-inch portrait of their dog or cat for Valentine's Day. See the finished portrait free, then order it framed for $99.",
};

function valentineFaq() {
  return [
  {
    q: "How does the free preview work?",
    a: "Upload a photo of your dog or cat and pick one of three styles. AI creates the portrait and shows it in a frame. You get two free previews and only pay if you order.",
  },
  {
    q: "What do I get for $99?",
    a: "One 12×16-inch portrait of your pet, printed on matte gallery paper and framed in a wood frame in Black or Natural Oak, printed and framed in the USA, with free US shipping and tracking.",
  },
  {
    q: "What is the 2-pack?",
    a: "For $149, get two 12×16-inch copies of the same portrait, with the same frame and delivery address. The digital file can be added to either option for $15 and is never pre-selected.",
  },
  {
    q: "Will it arrive in time for Valentine's Day?",
    a: cutoffSnapshot().faqDelivery,
  },
  {
    q: "What if I order late?",
    a: "Every order includes a printable Gift Reveal PDF once payment is confirmed and the file is ready, so you have something to give on the day even if the framed portrait is still on its way.",
  },
  {
    q: "What if it arrives damaged?",
    a: "Email a photo within 14 days of delivery and we'll send a free replacement. Because every portrait is made to order from your photo, we don't accept returns for a change of mind.",
  },
  ];
}

export default function ValentinesPetPortraitPage() {
  const FAQ = valentineFaq();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Valentine's Pet Portrait Gift", path: "/valentines-pet-portrait" },
        ])}
      />
      <JsonLd
        data={productJsonLd(
          "A framed 12×16-inch portrait of their dog or cat for Valentine's Day. See the finished portrait free, then order it framed.",
        )}
      />
      <JsonLd data={faqJsonLd(FAQ)} />

      <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">A framed pet portrait for Valentine&apos;s Day</h1>
      <p className="mt-3 text-lg text-umber">Their favorite face, framed for $99. Free US shipping.</p>

      <FunnelLink
        href="/create?style=royal"
        className="mt-4 inline-flex min-h-[54px] items-center justify-center rounded-ui bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover"
      >
        Preview their portrait free
      </FunnelLink>
      <AiDisclosure className="mt-3" />
      <p className="mt-2 text-small text-umber">$99 framed, 12×16″, free US shipping</p>
      <DeliveryNote className="mt-2" />

      <p className="mt-6 text-umber">
        Order two matching copies for $149. Upload one photo, preview your portrait,
        and only pay when you love it.
      </p>

      <section className="mt-8" aria-label="What you get">
        <h2 className="font-serif text-h2">What you get</h2>
        <table className="mt-4 w-full border-collapse text-small">
          <tbody>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Size</th>
              <td className="py-2 text-umber">12×16 inches, ready to hang</td>
            </tr>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Paper</th>
              <td className="py-2 text-umber">Matte gallery paper</td>
            </tr>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Frame</th>
              <td className="py-2 text-umber">Wood frame in Black or Natural Oak</td>
            </tr>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Made</th>
              <td className="py-2 text-umber">Printed and framed in the USA</td>
            </tr>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Shipping</th>
              <td className="py-2 text-umber">Free US shipping with tracking, all 50 states</td>
            </tr>
            <tr className="border-t border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Delivery</th>
              <td className="py-2 text-umber">
                Order by January 27, 2027 if you want the framed portrait before Valentine&apos;s Day. Typical arrival is about 5–10 business days. Dates are estimates, not a guaranteed arrival day.
              </td>
            </tr>
            <tr className="border-b border-rule">
              <th className="py-2 pr-4 text-left font-semibold">Digital file</th>
              <td className="py-2 text-umber">+$15 with either option, never pre-selected</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="mt-8" aria-label="Gift Reveal">
        <h2 className="font-serif text-h2">Something to give on the day</h2>
        <p className="mt-2 text-umber">
          Every order includes a printable Gift Reveal PDF once payment is confirmed and the file is ready. Print it, fold it, put it in an
          envelope — it&apos;s how they find out, even before the box shows up.
        </p>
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

      <div className="mt-10">
        <FunnelLink
          href="/create?style=royal"
          className="inline-flex min-h-[54px] items-center justify-center rounded-ui bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover"
        >
          Preview their portrait free
        </FunnelLink>
      </div>
    </main>
  );
}
