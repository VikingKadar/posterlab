"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_ORDER_SELECTION, quoteOrder, type OrderSelection } from "@/lib/product";
import { destination, fileIssue, labels, usd, type Collection, type Step } from "@/lib/studio-flow";
import type { Scene } from "@/lib/studio-catalog";
import { studioRecord, type StudioEvent } from "@/lib/studio-events";
import { Gallery, Header, Portrait, StudioHome } from "./portraits";
import { Packages, Receipt } from "./packages";

export function Studio({ collection }: { collection: Collection | null }) {
  const [hash, setHash] = useState("");
  const [photo, setPhoto] = useState("");
  const [permission, setPermission] = useState(false);
  const [issue, setIssue] = useState("");
  const [caption, setCaption] = useState("");
  const [dates, setDates] = useState("");
  const [selection, setSelection] = useState(DEFAULT_ORDER_SELECTION);
  const [previewId, setPreviewId] = useState("");
  const [completed, setCompleted] = useState(false);
  const [testing, setTesting] = useState(false);
  const [records, setRecords] = useState(() => [studioRecord("landing_view", "", DEFAULT_ORDER_SELECTION)]);
  const zoom = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const fileVersion = useRef(0);
  const { step, scene } = destination(hash, collection?.group ?? "pets", Boolean(previewId) && hash.startsWith("#" + previewId + "/"), completed);
  const isExample = photo === "example";
  const inscription = scene?.id === "C5" ? [caption.trim(), dates.trim()].filter(Boolean).join("  ·  ") : "";
  const quote = quoteOrder(selection);

  useEffect(() => {
    const readLocation = () => {
      setHash(window.location.hash);
      if (["#styles", "#collections"].includes(window.location.hash)) {
        const target = window.location.hash.slice(1);
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView());
      } else if (window.location.hash) {
        window.scrollTo(0, 0);
        main.current?.focus({ preventScroll: true });
      }
    };
    readLocation();
    window.addEventListener("hashchange", readLocation);
    return () => window.removeEventListener("hashchange", readLocation);
  }, []);

  useEffect(() => () => {
    if (photo.startsWith("blob:")) URL.revokeObjectURL(photo);
  }, [photo]);

  useEffect(() => () => { fileVersion.current++; }, []);

  function go(id: string, next: Step) {
    const target = next === "gallery" ? "#styles" : "#" + id + "/" + next;
    if (target === window.location.hash) {
      setHash(target);
      window.scrollTo(0, 0);
    } else window.location.hash = target;
  }

  function record(event: StudioEvent, id = scene?.id ?? "", value = selection) {
    const entry = studioRecord(event, id, value);
    setRecords(previous => [...previous.slice(-49), entry]);
  }

  function select(chosen: Scene) {
    record("style_selected", chosen.id);
    setCompleted(false);
    go(chosen.id, "photo");
  }

  function clearPhoto() {
    fileVersion.current++;
    setPreviewId("");
    setCompleted(false);
    setPhoto("");
    setPermission(false);
    setIssue("");
  }

  async function pick(file?: File) {
    if (!file) return;
    clearPhoto();
    const version = fileVersion.current;
    record("photo_upload_started");
    const error = fileIssue(file);
    if (error) return setIssue(error);
    const url = URL.createObjectURL(file);
    const check = new window.Image();
    check.src = url;
    try {
      await check.decode();
      if (version !== fileVersion.current) return URL.revokeObjectURL(url);
      setPhoto(url);
      record("photo_uploaded");
    } catch {
      URL.revokeObjectURL(url);
      if (version === fileVersion.current) setIssue("We couldn’t read this photo. Try a different one.");
    }
  }

  function sample() {
    clearPhoto();
    record("photo_upload_started");
    setPhoto("example");
    record("photo_uploaded");
  }

  function change(patch: Partial<OrderSelection>) {
    const next = { ...selection, ...patch };
    setSelection(next);
    setCompleted(false);
    record("variant_changed", scene?.id, next);
  }

  const compare = photo && !isExample && <div className="st-compare">
    <Image src={photo} alt="Your chosen photo" unoptimized width={82} height={82} />
    <small>Your photo stays on this device. The example uses a different subject.</small>
  </div>;

  const artwork = scene && <Portrait id={scene.id}
    frame={step === "photo" || selection.digitalOnly ? undefined : selection.frame}
    inscription={inscription} eager />;

  return <div className="studio">
    <div className="st-test">Studio demo. No charges or real orders.</div>
    <Header current={collection} />
    <main ref={main} tabIndex={-1}>
      {!collection ? <StudioHome /> : !scene ? <Gallery collection={collection} select={select} /> :
        <section className="st-build">
          <div className="st-progress">
            {step === "thanks" ? <span>Test complete</span> : <>
              <button onClick={() => go(scene.id, step === "photo" ? "gallery" : step === "preview" ? "photo" : "preview")}>Back</button>
              <ol>{(["gallery", "photo", "preview", "checkout"] as Step[]).map(s =>
                <li key={s} aria-current={s === step ? "step" : undefined}>{labels[s]}</li>)}</ol>
            </>}
          </div>
          <div className="st-columns ph-no-capture">
            <div className="st-exhibit">
              <figure className="st-wall">
                <button className="st-zoom" aria-label="Enlarge example portrait" onClick={() => zoom.current?.showModal()}>{artwork}</button>
                <figcaption>Example portrait. Tap to enlarge.</figcaption>
              </figure>
              {step !== "photo" && compare}
            </div>
            <div className="st-form">
              {step === "photo" && <>
                <h1>{scene.name}</h1>
                <p>{scene.photoTip}</p>
                {scene.id === "C5" && <div className="st-dedication">
                  <label>Pet’s name<input value={caption} maxLength={24} placeholder="Optional" autoComplete="off"
                    onChange={e => { setCaption(e.target.value); setCompleted(false); }} /></label>
                  <label>Dates<input value={dates} maxLength={20} placeholder="Optional" autoComplete="off"
                    onChange={e => { setDates(e.target.value); setCompleted(false); }} /></label>
                </div>}
                {photo ? <>
                  {isExample ? <p>Using the example portrait.</p> : compare}
                  {!isExample && <label className="st-permission"><input type="checkbox" checked={permission}
                    onChange={e => { setPermission(e.target.checked); if (!e.target.checked) setPreviewId(""); }} />
                    I have permission to use this photo.</label>}
                  <button className="st-cta" disabled={!(permission || isExample)} onClick={() => {
                    setPreviewId(scene.id);
                    setCompleted(false);
                    record("preview_generated");
                    go(scene.id, "preview");
                  }}>Preview the example</button>
                  <button className="st-link" onClick={clearPhoto}>Change photo</button>
                </> : <>
                  <label className="st-cta st-file">Choose a photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
                      void pick(e.target.files?.[0]);
                      e.target.value = "";
                    }} /></label>
                  <small>JPG, PNG or WebP up to 4 MB. Nothing is uploaded.</small>
                  {issue && <p role="alert">{issue}</p>}
                  <button className="st-link" onClick={sample}>Use a sample instead</button>
                </>}
                <small>AI-assisted example. This demo won’t transform your photo.</small>
              </>}
              {step === "preview" && <>
                <h1>{scene.name}</h1>
                <small>AI-assisted example. Your photo hasn’t been processed.</small>
                <Packages value={selection} change={change} next={() => {
                  record("checkout_started");
                  go(scene.id, "checkout");
                }} />
                <button className="st-link" onClick={() => go(scene.id, "gallery")}>Try another style</button>
              </>}
              {(step === "checkout" || step === "thanks") && <>
                <h1>{step === "checkout" ? "Review your order" : "Test order complete"}</h1>
                <p>{scene.name}</p>
                {inscription && <p>{inscription}</p>}
                <Receipt value={selection} />
                <p>{step === "checkout" ? "This is a simulation. No payment or delivery details are needed." : "Nothing was charged, printed or emailed."}</p>
                {step === "checkout" ?
                  <button className="st-cta" onClick={() => {
                    if (!completed) record("order_completed");
                    setCompleted(true);
                    go(scene.id, "thanks");
                  }}>{completed ? "See test receipt" : "Complete test order for " + usd(quote.amountCents)}</button> :
                  <Link className="st-cta" href="/studio">Start a new portrait</Link>}
              </>}
            </div>
          </div>
          <dialog ref={zoom} aria-label="Example portrait" onClick={e => { if (e.target === e.currentTarget) zoom.current?.close(); }}>
            <button className="st-link" onClick={() => zoom.current?.close()}>Close</button>
            {artwork}
            <p>{scene.name}. Example portrait.</p>
          </dialog>
        </section>}
    </main>
    <footer>
      <span>Posterlab</span>
      <button className="st-link" aria-expanded={testing} onClick={() => setTesting(!testing)}>Local test log ({records.length})</button>
      {testing && <section><p>Simulated events on this page only. Nothing is sent to analytics.</p>
        <pre tabIndex={0}>{JSON.stringify(records, null, 2)}</pre></section>}
    </footer>
  </div>;
}
