import Link from "next/link";
import { AiDisclosure } from "@/components/ai-disclosure";
import { FaqSection } from "@/components/faq-section";
import { TrustTable } from "@/components/trust-table";
import { WallFrame } from "@/components/wall-frame";
import { copy, fillCopy } from "@/lib/copy";
import { faqEntries } from "@/lib/content";
import { orderByDateLabel } from "@/lib/env";
import { faqJsonLd, JsonLd, organizationJsonLd, productJsonLd } from "@/lib/seo";
import { publicStyles } from "@/lib/styles";

export default function HomePage() {
  const styles = publicStyles();
  const orderByDate = orderByDateLabel();
  const supportEmail = process.env.SUPPORT_EMAIL || "hello@posterlab.ai";

  return (
    <main>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={productJsonLd("99", copy.hero.subhead)} />
      <JsonLd data={faqJsonLd(faqEntries())} />
      <section className="flex flex-col lg:grid lg:grid-cols-2 lg:items-center">
        <div className="order-first px-5 pt-6 lg:order-last lg:px-16">
          <h1 className="font-serif text-h1 text-balance lg:text-h1-lg">{copy.hero.h1}</h1>
          <p className="mt-2 max-w-[60ch] text-umber">{copy.hero.subhead}</p>
          <p className="mt-3 flex items-baseline gap-2">
            <span className="font-serif text-price font-medium tabular-nums">$99</span>
            <span className="text-small text-umber">framed, 12×16″, free US shipping</span>
          </p>
          <Link
            href="/create"
            className="mt-3 flex h-[54px] touch-manipulation items-center justify-center rounded-ui bg-ink text-[17px] font-semibold text-paper transition-colors duration-150 hover:bg-ink-hover lg:max-w-sm"
          >
            {copy.hero.cta_primary}
          </Link>
          <AiDisclosure className="mt-2.5 lg:max-w-sm" />
        </div>
        <div className="order-last lg:order-first">
          <WallFrame
            src="/images/hero-royal.jpg"
            alt="A black framed royal-style portrait of a golden retriever hanging on a warm gallery wall. Sample framed portrait."
            frame="black"
            width={160}
            eager
          />
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-2xl px-5 py-14" aria-labelledby="how-heading">
        <h2 id="how-heading" className="font-serif text-h2 text-balance lg:text-h2-lg">
          {copy.how_it_works.title}
        </h2>
        <ol className="mt-5 space-y-4">
          {copy.how_it_works.steps.map((step) => (
            <li key={step.number} className="border-t border-rule pt-4">
              <div className="flex gap-4">
                <span className="font-serif text-price tabular-nums text-umber">{step.number}</span>
                <div>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-umber">{step.body}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="styles" className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="styles-heading">
        <h2 id="styles-heading" className="font-serif text-h2 text-balance lg:text-h2-lg">
          {copy.styles.section_title}
        </h2>
        <p className="mt-2 max-w-[60ch] text-umber">{copy.styles.section_subtitle}</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {styles.map((style) => (
            <Link
              key={style.id}
              href={`/create?style=${style.id}`}
              className="group block border border-rule bg-white p-5 transition-colors hover:border-ink"
            >
              <div
                className="mb-4 h-24"
                aria-hidden="true"
                style={{ background: `linear-gradient(140deg, ${style.swatch.from}, ${style.swatch.to})` }}
              />
              <h3 className="font-serif text-[24px]">{style.name}</h3>
              <p className="mt-1 text-small text-burgundy">{style.tagline}</p>
              <p className="mt-2 text-small text-umber">{style.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="quality-heading">
        <h2 id="quality-heading" className="font-serif text-h2 text-balance lg:text-h2-lg">
          {copy.quality.title}
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {copy.quality.facts.map((fact) => (
            <li key={fact} className="border-t border-rule pt-3 text-umber">
              {fact}
            </li>
          ))}
        </ul>
      </section>

      <TrustTable founderName="Viking" supportEmail={supportEmail} />

      <FaqSection />

      <section className="border-t border-rule px-5 py-14 text-center">
        <h2 className="mx-auto max-w-2xl font-serif text-h2 text-balance lg:text-h2-lg">{copy.bottom_cta.title}</h2>
        <Link
          href="/create"
          className="mt-4 inline-flex min-h-[54px] items-center justify-center rounded-ui bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover"
        >
          {copy.bottom_cta.button}
        </Link>
        <p className="mt-3 text-small text-umber">{copy.bottom_cta.note}</p>
        <p className="mt-2 text-small text-umber">
          {fillCopy(copy.hero.deadline_note, { ORDER_BY_DATE: orderByDate })}
        </p>
      </section>
    </main>
  );
}
