import type { Metadata } from "next";
import Link from "next/link";
import { PrivacyChoices } from "@/components/privacy-choices";
import { storefrontCollections } from "@/lib/collections";
import { copy } from "@/lib/copy";
import { flowsEnabled } from "@/lib/flows-mode";
import type { Group } from "@/lib/studio-catalog";
import { SceneArt } from "./scene-art";
import css from "./store.module.css";

const text = copy.collection_examples;

function collectionFor(group: Group) {
  const collection = storefrontCollections.find(c => c.group === group);
  if (!collection) throw new Error("Missing portrait collection");
  return collection;
}

export function collectionMetadata(group: Group): Metadata {
  const { href } = collectionFor(group);
  const title = text[group].title + " · Posterlab";
  const description = text[group].description + " " + (flowsEnabled() ? text.test_status : text.status);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: href },
    openGraph: { title, description, url: href, images: [] },
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Public illustrations only. No session, upload form, price offer or order link. */
export function CollectionExamples({ group }: { group: Group }) {
  const collection = collectionFor(group);
  const hero = collection.styles.find(scene => scene.id === collection.hero)!;
  const otherExamples = collection.styles.filter(scene => scene !== hero);
  const intro = text[group];

  return <>
    <header className={css.top}>
      <Link href="/" prefetch={false} aria-label="Posterlab home">Posterlab</Link>
      <nav aria-label={text.collections}>
        {storefrontCollections.map(c => <Link key={c.path} href={c.href} prefetch={false}
          aria-current={c.group === group ? "page" : undefined}>{c.label}</Link>)}
      </nav>
    </header>
    <main className={css.picker}>
      <div className={css.wall}>
        <figure className={css.hero}>
          <div className={css.mount}>
            <SceneArt scene={hero} eager />
          </div>
          <figcaption>{text.label}<br/>{hero.name}</figcaption>
        </figure>
        <div className={css.legend}>
          <h1>{intro.title}</h1>
          <p>{intro.description}</p>
        </div>
      </div>
      <div className={css.controls}>
        <p className="mb-3">{text.status}</p>
        <a className={css.cta} href="#examples">{text.more}</a>
        <p className={css.tip}>{intro.tip}</p>
        <ul id="examples" tabIndex={-1} aria-label={text.more} className="grid grid-cols-2 gap-5 pt-4">
          {otherExamples.map(scene => <li key={scene.id}>
            <figure className={css.hero}>
              <div className={css.mount}>
                <SceneArt scene={scene} />
              </div>
              <figcaption>
                <span className="block font-semibold text-ink">{scene.name}</span>
                {text.label}
              </figcaption>
            </figure>
          </li>)}
        </ul>
      </div>
    </main>
    <footer className={css.foot}>
      <nav aria-label="Footer">
        <Link href="/contact" prefetch={false}>{text.help}</Link>
        <Link href="/privacy" prefetch={false}>{text.privacy}</Link>
      </nav>
      <PrivacyChoices />
    </footer>
  </>;
}
