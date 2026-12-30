import Link from "next/link";
import { storefrontCollections } from "@/lib/collections";
import { PRODUCT } from "@/lib/product";
import { usd } from "@/lib/studio-flow";
import { SceneArt } from "./scene-art";
import css from "./store.module.css";

export function CollectionHome() {
  return <main className={css.home}>
    <div className={css.intro}>
      <h1>A portrait from<br/>one favorite photo.</h1>
      <p>Pick a collection to see five styles.</p>
    </div>
    <nav aria-label="Choose a collection" className={css.hall}>
      {storefrontCollections.map((c,index) => {
        const sample = c.styles.find(s => s.id === c.hero)!;
        return <Link key={c.path} href={c.href} className={css.door}>
          <div className={css.hanging}>
            <span className={css.mount} data-finish={index === 0 ? "black" : "oak"}>
              <SceneArt scene={sample} decorative eager={index === 0}/>
            </span>
          </div>
          <div className={css.plaque}>
            <span>{c.label}</span>
            <span>{["Dogs & cats", "His portrait", "Pet memorials"][index]}</span>
            <span>View styles</span>
          </div>
        </Link>;
      })}
    </nav>
    <div className={css.facts}>
      <p className={css.price}>{usd(PRODUCT.basePriceCents)} framed <span>·</span> 12 × 16 in</p>
      <p>Black or natural oak. Preview before you pay.</p>
      <p>AI-assisted example portraits. This local test applies a photo effect only.</p>
    </div>
    <section className={css.explain} id="how-it-works">
      <h2>How it works</h2>
      <ol>
        <li><h3>Choose a style</h3>Pick the setting that reminds you of them. You can change it before creating the preview.</li>
        <li><h3>Add one photo</h3>Choose a clear, well-lit picture you have permission to use. Check the preview in this browser.</li>
        <li><h3>See it on the wall</h3>Compare the frames and sizes. The 12 × 16 in print is the only size available in this test checkout.</li>
      </ol>
    </section>
  </main>;
}
