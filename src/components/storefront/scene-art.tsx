import Image from "next/image";
import { scenes, type Scene } from "@/lib/studio-catalog";
import css from "./store.module.css";

/** Each 3:4 cell belongs to the public example sheet. Never use this for an upload. */
export function SceneArt({scene, decorative, eager}: {scene: Scene; decorative?: boolean; eager?: boolean}) {
  const index = scenes.findIndex(s => s.id === scene.id);
  return <span className={css.art}>
    <span style={{
      position: "absolute", width: "505%", height: "303%",
      left: -(index % 5 * 101 + 0.5) + "%", top: -(Math.floor(index / 5) * 101 + 0.5) + "%",
    }}>
      <Image src="/images/studio-grid.png" alt={decorative ? "" : scene.alt} fill sizes="1402px" priority={eager}
        loading="eager" decoding={eager ? "sync" : "async"}/>
    </span>
  </span>;
}
