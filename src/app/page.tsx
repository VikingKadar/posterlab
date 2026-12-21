import Image from "next/image";
import Link from "next/link";
import { copy, fillCopy } from "@/lib/copy";
import { orderByDateLabel } from "@/lib/env";
import { publicStyles } from "@/lib/styles";

export default function HomePage() {
  const styles = publicStyles();
  const orderByDate = orderByDateLabel();
  return (
    <main className="home">
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">{copy.hero.eyebrow}</p>
            <h1>{copy.hero.h1}</h1>
            <p className="lede">{copy.hero.subhead}</p>
            <div className="hero-offer">
              <p className="price-anchor">{copy.hero.price_anchor}</p>
              <div className="cta-stack">
                <Link className="button button-lg" href="/create">
                  {copy.hero.cta_primary}
                </Link>
                <span className="microcopy">{copy.hero.cta_microcopy}</span>
              </div>
            </div>
            <ul className="trust-row" aria-label="Why Posterlab">
              {copy.hero.trust_row.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="deadline-note">
              {fillCopy(copy.hero.deadline_note, { ORDER_BY_DATE: orderByDate })}
            </p>
          </div>

          <figure className="hero-figure">
            <div className="hero-photo">
              <Image
                src="/images/hero-royal.jpg"
                width={540}
                height={838}
                priority
                sizes="(max-width: 820px) 44vw, 420px"
                alt="A black framed royal-style portrait of a golden retriever hanging on a warm gallery wall. Sample framed portrait."
              />
            </div>
            <figcaption>Sample framed portrait</figcaption>
          </figure>
        </div>
      </section>

      <section className="wrap proof-strip" aria-label="Product facts">
        {copy.loading.quality_facts.map((fact, index) => (
          <article className="proof-item" key={fact}>
            <span className="proof-index">0{index + 1}</span>
            <p>{fact}</p>
          </article>
        ))}
      </section>

      <section className="wrap section styles-section" id="styles">
        <div className="section-heading">
          <p className="eyebrow">Three styles · 12×16&quot; framed</p>
          <h2>{copy.styles.section_title}</h2>
          <p className="lede">{copy.styles.section_subtitle}</p>
        </div>
        <div className="style-grid">
          {styles.map((style, index) => (
            <Link className={`style-card style-card--${style.id}`} href={`/create?style=${style.id}`} key={style.id}>
              <div
                className="style-art"
                style={{
                  ["--swatch-from" as string]: style.swatch.from,
                  ["--swatch-to" as string]: style.swatch.to,
                  ["--swatch-accent" as string]: style.swatch.accent,
                }}
                aria-hidden="true"
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
              </div>
              <div className="style-card-body">
                <h3>{style.name}</h3>
                <p className="style-tagline">{style.tagline}</p>
                <p>{style.description}</p>
                <p className="style-best">
                  <span>Best for</span> {style.bestFor}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap section closing-cta">
        <div className="closing-card">
          <div>
            <p className="eyebrow">Valentine&apos;s Day 2027</p>
            <h2>{copy.hero.price_anchor}</h2>
            <p className="lede">{copy.hero.subhead}</p>
            <p className="deadline-note">{fillCopy(copy.hero.deadline_note, { ORDER_BY_DATE: orderByDate })}</p>
          </div>
          <div className="cta-stack">
            <Link className="button button-lg" href="/create">
              {copy.hero.cta_primary}
            </Link>
            <span className="microcopy">{copy.hero.cta_microcopy}</span>
            <p className="privacy-note">{copy.upload.privacy_promise}</p>
          </div>
        </div>
      </section>
    </main>
  );
}
