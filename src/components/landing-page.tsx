import Image from "next/image";
import Link from "next/link";
import { FunnelLink } from "@/components/funnel-link";
import { portraitHelp } from "@/lib/portrait-help";
import { getStyle } from "@/lib/styles";
import { flowsEnabled } from "@/lib/flows-mode";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  JsonLd,
  landingStyleId,
  productJsonLd,
  type LandingContent,
  type LandingSlug,
} from "@/lib/seo";

export function LandingPage({ slug, content }: { slug: LandingSlug; content: LandingContent }) {
  const styleId = landingStyleId(slug);
  const ctaHref = `/create?style=${styleId}`;
  const styleName = getStyle(styleId)!.name;
  const tip = slug === "custom-dog-portrait" ? portraitHelp.dog
    : slug === "custom-cat-portrait" ? portraitHelp.cat : undefined;
  const action = tip ? `Preview in ${styleName}` : content.cta;
  const breadcrumb = (content.breadcrumb ?? [content.h1]).map((name, index, all) => {
    if (index === 0) return { name, path: "/" };
    if (index === all.length - 1) return { name, path: content.path };
    return { name }; // intermediate items have no distinct URL in this build
  });

  return (
    <main className="mx-auto max-w-3xl px-5 py-5 sm:py-10">
      <JsonLd data={breadcrumbJsonLd(breadcrumb)} />
      <JsonLd data={productJsonLd(content.meta_description)} />
      {content.faq?.length ? <JsonLd data={faqJsonLd(content.faq)} /> : null}

      <h1 className="font-serif text-[28px] leading-[1.06] text-balance sm:text-h1 lg:text-h1-lg">{content.h1}</h1>
      <div className="mt-4 grid grid-cols-[40%_1fr] items-center gap-4 sm:gap-8">
        <figure>
          <Image width={320} height={427} className="w-full" priority
            src={`/images/sample-${styleId}.webp`}
            alt={`Example pet portrait in ${styleName}`} />
          <figcaption className="mt-1 text-center text-small text-umber">Example portrait</figcaption>
        </figure>
        <div>
          {tip && <h2 className="font-serif text-2xl leading-tight sm:text-4xl">{styleName}</h2>}
          <p className="mt-2 text-small text-umber sm:text-lg">{content.subhead}</p>
          <p className="mt-2 text-small">12 × 16 in<br />Black or natural oak</p>
        </div>
      </div>
      <p className="mt-3 text-small text-umber">{portraitHelp.price}</p>

      <FunnelLink
        href={ctaHref}
        className="mt-4 inline-flex min-h-[56px] w-full items-center justify-center rounded-ui bg-ink px-3 text-[16px] font-semibold text-paper transition-colors hover:bg-ink-hover"
      >
        {action}
      </FunnelLink>
      {tip && <p className="mt-3 text-small text-umber">{tip}</p>}
      <p className="mt-2 text-small text-umber">{flowsEnabled()
        ? "This test uses a photo effect. Your preview will have a watermark."
        : "AI-assisted example portraits. Preview before you pay."}</p>

      {content.intro ? <p className="mt-8 text-umber">{content.intro}</p> : null}

      {content.blocks?.length ? (
        <section className="mt-8 space-y-6" aria-label="Highlights">
          {content.blocks.map((block) => (
            <div key={block.title} className="border-t border-rule pt-4">
              <h2 className="font-serif text-h2">{block.title}</h2>
              <p className="mt-1 text-umber">{block.body}</p>
            </div>
          ))}
        </section>
      ) : null}

      {content.examples?.length ? (
        <section className="mt-8" aria-label="Examples">
          <h2 className="font-serif text-h2">{content.examples_title ?? "Three styles, one very good pet."}</h2>
          <ul className="mt-3 space-y-1 text-umber">
            {content.examples.map((example) => (
              <li key={example.caption}>{example.caption}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {content.photo_guide ? (
        <section className="mt-8" aria-label="Photo guide">
          <h2 className="font-serif text-h2">{content.photo_guide.title}</h2>
          <ol className="mt-4 space-y-3">
            {content.photo_guide.steps.map((step) => (
              <li key={step.title} className="border-t border-rule pt-3">
                <span className="font-semibold">{step.title}. </span>
                <span className="text-umber">{step.body}</span>
              </li>
            ))}
          </ol>
          <h3 className="mt-6 font-semibold">{content.photo_guide.coat_tips_title}</h3>
          <ul className="mt-2 space-y-1 text-umber">
            {content.photo_guide.coat_tips.map((tip) => (
              <li key={tip.coat}>
                <strong>{tip.coat}:</strong> {tip.tip}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {content.faq?.length ? (
        <section className="mt-10" aria-label="Frequently asked questions">
          <h2 className="font-serif text-h2">Questions, answered.</h2>
          <dl className="mt-4 border-b border-rule">
            {content.faq.map((entry) => (
              <div key={entry.q} className="border-t border-rule py-4">
                <dt className="font-semibold">{entry.q}</dt>
                <dd className="mt-1 text-umber">{entry.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {content.internal_links?.length ? (
        <nav className="mt-8 border-t border-rule pt-6 text-small" aria-label="Related pages">
          {content.internal_links.map((link) => (
            <Link key={link.href} href={link.href} className="mr-4 inline-block text-ink underline-offset-4 hover:underline">
              {link.anchor}
            </Link>
          ))}
        </nav>
      ) : null}

      {content.cross_link ? (
        <p className="mt-8 text-small text-umber">
          {content.cross_link.text}{" "}
          <Link href={content.cross_link.href} className="text-ink underline underline-offset-4">
            {content.cross_link.anchor}
          </Link>
        </p>
      ) : null}

      <div className="mt-10">
        <FunnelLink
          href={ctaHref}
          className="inline-flex min-h-[54px] items-center justify-center rounded-ui bg-ink px-6 text-[17px] font-semibold text-paper transition-colors hover:bg-ink-hover"
        >
          {action}
        </FunnelLink>
      </div>
    </main>
  );
}
