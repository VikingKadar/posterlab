import Link from "next/link";
import { publicStyles } from "@/lib/styles";
import { PRODUCT } from "@/lib/product";

export default function HomePage() {
  const styles = publicStyles();
  return (
    <main>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">Valentine&apos;s Day 2027 · United States</p>
            <h1>A framed portrait of someone you love.</h1>
            <p className="lede">
              Upload a photo of your pet or your dad, pick a style, and preview a custom portrait.
              If you want it, we print it at 12×16 and set it in an oak frame.
            </p>
            <div className="actions">
              <Link className="button" href="/create">
                Create a preview
              </Link>
              <span className="price-note">
                ${PRODUCT.priceUsd} · {PRODUCT.sizeLabel} · {PRODUCT.shippingLabel}
              </span>
            </div>
          </div>
          <div className="stage-card">
            <div className="frame" aria-hidden="true">
              <div className="mat">
                <div className="portrait-plate">
                  <strong>12×16</strong>
                  <span>One oak frame. One portrait.</span>
                </div>
              </div>
            </div>
            <div className="chips" aria-label="Styles">
              {styles.map((style) => (
                <span className="chip" key={style.id}>
                  {style.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>Four styles. That&apos;s the whole shop.</h2>
          <p className="prose">
            Each style is a fixed prompt. The preview shows you the result before you pay. These
            cards describe the direction. They are not photos of finished orders.
          </p>
          <div className="style-grid">
            {styles.map((style) => (
              <Link className="style-link" href={`/create?style=${style.id}`} key={style.id}>
                <article className="card">
                  <div
                    className="swatch"
                    style={{
                      ["--swatch-from" as string]: style.swatch.from,
                      ["--swatch-to" as string]: style.swatch.to,
                      ["--swatch-accent" as string]: style.swatch.accent,
                    }}
                    aria-hidden="true"
                  />
                  <p className="audience">{style.audience}</p>
                  <h3>{style.name}</h3>
                  <p>{style.summary}</p>
                </article>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>How it works</h2>
          <div className="steps">
            <article className="step">
              <span>01</span>
              <h3>Pick a style</h3>
              <p>Royal, watercolor, a king, or dad with the dog.</p>
            </article>
            <article className="step">
              <span>02</span>
              <h3>Upload a photo</h3>
              <p>JPG, PNG, or WebP, up to 10 MB. A person-check runs when it is configured.</p>
            </article>
            <article className="step">
              <span>03</span>
              <h3>Preview in about a minute</h3>
              <p>The preview is small and watermarked. It is there so you can decide.</p>
            </article>
            <article className="step">
              <span>04</span>
              <h3>Pay only if you want the print</h3>
              <p>The full-resolution file is made after payment, then sent to the printer.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>Plain facts</h2>
          <div className="facts">
            <article className="fact">
              <h3>One product</h3>
              <p>
                {PRODUCT.frameLabel}. {PRODUCT.sizeLabel}. ${PRODUCT.priceUsd},{" "}
                {PRODUCT.shippingLabel.toLowerCase()}. No other sizes.
              </p>
            </article>
            <article className="fact">
              <h3>AI-created</h3>
              <p>
                Portraits are generated from your photo. Likeness varies. Look at the preview
                before you pay. We do not publish customer reviews.
              </p>
            </article>
            <article className="fact">
              <h3>Photos are deleted</h3>
              <p>
                Uploads and generated images are kept for 30 days. Cleanup runs when the next
                preview starts, until a daily job exists. Read the{" "}
                <Link href="/privacy">photo retention note</Link>.
              </p>
            </article>
          </div>
          <p className="prose">
            Valentine&apos;s Day orders need to be placed in early February so they can be printed
            and shipped. We will publish the last order day before the shop opens.
          </p>
        </div>
      </section>
    </main>
  );
}
