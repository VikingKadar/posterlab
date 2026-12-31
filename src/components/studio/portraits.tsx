import Image from "next/image";
import Link from "next/link";
import { scenes, type Scene } from "@/lib/studio-catalog";
import { collections, usd, type Collection } from "@/lib/studio-flow";
import { PRODUCT, type FrameId } from "@/lib/product";

/** The illustration is one 5 x 3 sheet. Inset each cell slightly to hide rounding seams. */
export function Portrait({ id, frame, eager, inscription }: {
  id: string; frame?: FrameId; eager?: boolean; inscription?: string;
}) {
  const index = scenes.findIndex(s => s.id === id);
  const scene = scenes[index];
  const content = <span className="st-print">
    <span style={{
      position: "absolute", width: "505%", height: "303%",
      left: -(index % 5 * 101 + 0.5) + "%", top: -(Math.floor(index / 5) * 101 + 0.5) + "%",
    }}>
      <Image src="/images/studio-grid.png" alt={scene.alt} fill sizes="1402px" priority={eager} />
    </span>
    {inscription && <span className="st-inscription">{inscription}</span>}
  </span>;
  if (!frame) return content;
  return <span className="frame" data-frame={frame}><span className="moulding">{content}</span></span>;
}

export function Header({ current }: { current: Collection | null }) {
  return <header className="st-head">
    <Link className="st-brand" href="/studio">Posterlab</Link>
    <nav aria-label="Collections">
      {collections.map(c => <Link key={c.path} href={"/studio/" + c.path}
        aria-current={c.path === current?.path ? "page" : undefined}>{c.label}</Link>)}
    </nav>
  </header>;
}

const disclosure = "AI-assisted artwork. This demo shows example portraits only.";
export function StudioHome() {
  return <>
    <section className="st-hero">
      <figure className="st-wall">
        <div className="st-trio">
          <Portrait id="M2" frame="oak" eager />
          <Portrait id="D1" frame="black" eager />
          <Portrait id="C2" frame="oak" eager />
        </div>
        <figcaption>Example portraits</figcaption>
      </figure>
      <div className="st-intro">
        <h1>A favorite face, framed.</h1>
        <p>Turn one photo into a portrait for someone you love. See the style before choosing a frame.</p>
        <p className="st-fact">{PRODUCT.sizeLabel} framed for {usd(PRODUCT.basePriceCents)}. Free U.S. shipping.</p>
        <a className="st-cta" href="#collections">Choose a collection</a>
        <small>{disclosure}</small>
      </div>
    </section>
    <section id="collections" className="st-section">
      <h2>Who’s in the portrait?</h2>
      <div className="st-collections">
        {collections.map((c, i) => <Link key={c.path} href={"/studio/" + c.path}>
          <Portrait id={["D2", "M1", "C1"][i]} />
          <div><h3>{c.name}</h3><span>{c.lead}</span><b>Explore five styles</b></div>
        </Link>)}
      </div>
    </section>
    <section className="st-section st-guide">
      <h2>How it works</h2>
      <ol>
        <li><h3>Choose a scene</h3>Find a portrait style that feels like them.</li>
        <li><h3>Try a photo</h3>Use a sample or choose a photo on this device. The demo keeps it here.</li>
        <li><h3>Pick a frame</h3>Compare Black and Natural Oak and check the total before a simulated checkout.</li>
      </ol>
    </section>
    <section className="st-section st-guide">
      <h2>Before you begin</h2>
      <details><summary>Will I see my own portrait?</summary><p>You can compare a photo on your device with a sample. This studio demo doesn’t generate a new image or upload your photo.</p></details>
      <details><summary>What comes with two frames?</summary><p>Two copies of the same portrait, with the same frame finish, to one U.S. address. One high-resolution file is an optional extra for {usd(PRODUCT.digitalBumpCents)}.</p></details>
      <details><summary>Will I be charged?</summary><p>No. The test checkout doesn’t collect a card or address, place a real order or send an email.</p></details>
    </section>
  </>;
}

export function Gallery({ collection, select }: { collection: Collection; select: (scene: Scene) => void }) {
  const cards = scenes.filter(s => s.group === collection.group);
  const hero = cards.find(s => s.id === collection.hero)!;
  return <>
    <section className="st-hero">
      <figure className="st-wall">
        <div className="st-solo"><Portrait id={hero.id} frame={collection.group === "memorial" ? "oak" : "black"} eager /></div>
        <figcaption>Example portrait in {hero.name}</figcaption>
      </figure>
      <div className="st-intro">
        <h1>{collection.title}</h1>
        <p>{collection.lead}</p>
        <p className="st-fact">{PRODUCT.sizeLabel} framed for {usd(PRODUCT.basePriceCents)}. Free U.S. shipping.</p>
        <button className="st-cta" onClick={() => select(hero)}>Try {hero.name}</button>
        <small>{disclosure}</small>
        <a className="st-link" href="#styles">See all five styles</a>
      </div>
    </section>
    <section id="styles" className="st-section">
      <h2>{collection.name}</h2><p>Choose an example portrait to try its style.</p>
      <div className="st-cards">{cards.map(s => <button key={s.id} onClick={() => select(s)}>
        <Portrait id={s.id} />
        <span className="st-caption"><em>{s.name}</em>{s.blurb}</span>
      </button>)}</div>
    </section>
  </>;
}
