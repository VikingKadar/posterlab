"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { preparePhoto } from "@/lib/client-resize";
import { readInscription, type InscriptionIssue } from "@/lib/inscription";
import { scenes, type Scene } from "@/lib/studio-catalog";
import { exampleForScene, styleForScene, type StorefrontCollection } from "@/lib/collections";
import { portraitHelp } from "@/lib/portrait-help";
import { PRODUCT } from "@/lib/product";
import { usd } from "@/lib/studio-flow";
import { SceneArt } from "./scene-art";
import css from "./store.module.css";

type Photo = NonNullable<Awaited<ReturnType<typeof preparePhoto>>>;
type PickerProps = {
  initialScene: Scene;
  collection: StorefrontCollection;
  left: number | null;
  maxMb: number;
  offerSlug?: string;
  recent: { id: string; title: string }[];
};

// Let visitors try every step without supplying a real photo. Extract one public illustration.
async function exampleFile(scene: Scene) {
  const img = new Image();
  const sample = exampleForScene(scene);
  img.src = sample ?? "/images/studio-grid.png";
  await img.decode();
  const i = scenes.findIndex(s => s.id === scene.id);
  const w = img.naturalWidth / 5, h = img.naturalHeight / 3;
  const canvas = document.createElement("canvas");
  canvas.width = 276;
  canvas.height = 368;
  const ctx = canvas.getContext("2d");
  if (!ctx || i < 0) throw new Error();
  if (sample) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  else ctx.drawImage(img, (i % 5) * w + 2, Math.floor(i / 5) * h + 2, w - 4, h - 6, 0, 0, 276, 368);
  const file = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!file) throw new Error();
  return new File([file], "example.png", { type: "image/png" });
}

export function CollectionPicker({initialScene, collection, left, recent, maxMb, offerSlug}: PickerProps) {
  const [scene, setScene] = useState(initialScene);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState<"photo" | "submit" | null>(null);
  const [rights, setRights] = useState(false);
  const [issue, setIssue] = useState<{ message: string; field?: InscriptionIssue["field"] } | null>(null);
  const [name, setName] = useState("");
  const [years, setYears] = useState("");
  const step = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const person = collection.group === "men";
  const caption = scene.id === "C5";
  const locked = left === 0;
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  useEffect(() => () => { if (photo?.thumbnail) URL.revokeObjectURL(photo.thumbnail); }, [photo]);
  useEffect(() => () => { attempt.current++; }, []);
  useEffect(() => {
    if (issue?.field) {
      step.current?.querySelector<HTMLInputElement>('[name="' + issue.field + '"]')?.focus({preventScroll:true});
    }
    if (photo || issue) step.current?.scrollIntoView({block:"nearest"});
  }, [photo, issue]);

  function clearPhoto() {
    attempt.current++;
    setBusy(null);
    setRights(false);
    setPhoto(null);
    setName("");
    setYears("");
    setIssue(null);
    setSample(false);
  }

  async function load(file: File | "example") {
    if (busy || locked) return;
    const id = ++attempt.current;
    setIssue(null);
    setRights(false);
    setBusy("photo");
    try {
      const prepared = await preparePhoto(file === "example" ? await exampleFile(scene) : file, maxMb * 1024 * 1024);
      if (id !== attempt.current) {
        if (prepared?.thumbnail) URL.revokeObjectURL(prepared.thumbnail);
        return;
      }
      if (!prepared) throw new Error();
      setPhoto(prepared);
      setSample(file === "example");
    } catch {
      if (id === attempt.current) setIssue({
        message: "We couldn’t open that photo. " + (photo ? "Your previous photo is still selected. " : "") +
          "Try a JPG or PNG up to " + maxMb + " MB."
      });
    } finally {
      if (id === attempt.current) setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !photo || locked || !rights) return;
    if (caption) {
      const result = readInscription(name, years);
      if ("field" in result) {
        setIssue(result);
        return;
      }
    }
    const data = new FormData(event.currentTarget);
    data.set("photo", photo.file, "portrait." + (photo.file.type.split("/")[1] || "jpg"));
    data.set("styleId", styleForScene(scene));
    data.set("permission", "yes");
    if (person) data.set("adult", "yes");
    setIssue(null);
    setBusy("submit");
    try {
      const response = await fetch("/api/previews", { method: "POST", body: data, referrerPolicy: "no-referrer" });
      const result = await response.json() as {id?: string; error?: string};
      if (!response.ok || !result.id) {
        setIssue({message:result.error || "Couldn’t create a preview. Please try again."});
        setBusy(null);
        return;
      }
      window.location.assign("/preview/" + encodeURIComponent(result.id) + (offerSlug ? "?offer=" + encodeURIComponent(offerSlug) : ""));
    } catch {
      setIssue({message:"Check your connection and try again. Your photo is still selected."});
      setBusy(null);
    }
  }

  return <main className={css.picker}>
    <div className={css.wall}>
      <figure className={css.hero}>
        <div className={css.mount} data-finish={scene.group === "memorial" || scene.id === "D3" ? "oak" : "black"}>
          <SceneArt scene={scene} eager/>
        </div>
        <figcaption>Example portrait</figcaption>
      </figure>
      <div className={css.legend} aria-live="polite">
        <h1>{scene.name}</h1>
        <p>{scene.blurb}</p>
        <p className={css.tag}>{usd(PRODUCT.basePriceCents)} framed <span>12 × 16 in</span></p>
      </div>
    </div>
    <form method="post" onSubmit={submit} className={css.controls}>
      <fieldset disabled={!ready || !!busy}>
        <legend>{collection.name} <span>Choose a style</span></legend>
        <div className={css.thumbs}>
          {collection.styles.map((s, i) => <label key={s.id} title={s.name}>
            <input className="sr-only" type="radio" name="style" value={styleForScene(s)} aria-label={s.name}
              checked={scene.id === s.id} onChange={() => {setScene(s); setIssue(null); if (sample) clearPhoto();}}/>
            <SceneArt scene={s} decorative/>
            <span>{i + 1}</span>
          </label>)}
        </div>
      </fieldset>
      {locked ? <section className={css.previous}>
        <h2>You’ve used your free previews.</h2>
        <p>Reopen a portrait below or try another photo tomorrow.</p>
        {recent.map(j => <a key={j.id} href={"/preview/" + j.id} className={css.cta}>View {j.title}</a>)}
        <Link href="/">All portraits</Link>
      </section> : <>
        <p className={css.tip}>{scene.photoTip}</p>
        <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp,image/heif,image/heic,.heic,.heif"
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void load(file);
          }}/>
        <div ref={step} className={css.step}>
          {photo ? <>
            <div className={css.selected}>
              {photo.thumbnail &&
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.thumbnail} alt="Selected photo" className="ph-no-capture"/>}
              <span role="status">{busy === "photo" ? "Opening photo…" : sample ? "Example selected" : "Photo selected"}</span>
              <button type="button" disabled={!!busy} onClick={() => input.current?.click()}>Change</button>
              <button type="button" disabled={!!busy} onClick={clearPhoto}>Remove</button>
            </div>
            {caption && <fieldset className={css.caption} disabled={!!busy}>
              <legend>Inscription <span>Optional</span></legend>
              <label>Name<input name="memorialName" placeholder="Luna" maxLength={26} autoComplete="off"
                value={name} onChange={e => {setName(e.target.value); if (issue?.field === "memorialName") setIssue(null);}}
                aria-invalid={issue?.field === "memorialName"} aria-describedby={issue?.field === "memorialName" ? "photo-error" : undefined}/></label>
              <label>Year or years<input name="memorialYears" placeholder="2010–2025" maxLength={13} autoComplete="off"
                value={years} onChange={e => {setYears(e.target.value); if (issue?.field === "memorialYears") setIssue(null);}}
                aria-invalid={issue?.field === "memorialYears"} aria-describedby={issue?.field === "memorialYears" ? "photo-error" : undefined}/></label>
            </fieldset>}
            {issue?.field && <p id="photo-error" role="alert" className={css.problem}>{issue.message}</p>}
            <label className={css.permission}>
              <input type="checkbox" required disabled={!!busy} checked={rights} onChange={e => setRights(e.target.checked)}/>
              <span>I have permission to use this photo{person ? " and the person pictured is an adult" : ""}.</span>
            </label>
            <button type="submit" className={css.cta} disabled={!!busy || !rights}>
              {busy === "submit" ? "Creating preview…" : "Preview my portrait"}
            </button>
          </> : <>
            <button type="button" disabled={!ready || !!busy} className={css.cta} onClick={() => input.current?.click()}>
              {busy === "photo" ? "Opening photo…" : "Choose a photo"}
            </button>
            <button type="button" className={css.alt} disabled={!ready || !!busy} onClick={() => void load("example")}>Try an example instead</button>
          </>}
          {issue && !issue.field && <p role="alert" className={css.problem}>{issue.message}</p>}
        </div>
        <p className={css.notice}>This test uses a built-in photo effect and adds a watermark. No outside AI service is involved.</p>
        <p className={css.note}>JPG, PNG, WebP or HEIC up to {maxMb} MB. {left === null ? "" : left === 1 ? "One preview left." : left + " previews left."}</p>
        <details className={css.help}>
          <summary>Sizes and prices</summary>
          <p>{portraitHelp.price}</p>
          <p>The test checkout offers only 12 × 16 in. Other sizes are for comparison.</p>
        </details>
        <Link href="/privacy" className={css.alt}>How we use photos</Link>
      </>}
    </form>
  </main>;
}
