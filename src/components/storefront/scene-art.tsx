import Image from "next/image";
import { exampleForScene } from "@/lib/collections";
import { scenes, type Scene } from "@/lib/studio-catalog";
import css from "./store.module.css";

/** Only public examples. Never use this component for a customer's upload. */
export function SceneArt({scene, decorative, eager}: {scene: Scene; decorative?: boolean; eager?: boolean}) {
  const sample = exampleForScene(scene);
  if (sample) return <span className={css.art}>
    <Image src={sample} alt={decorative ? "" : scene.id === "D2" ? "Dog in a red velvet jacket with gold trim" : scene.alt}
      fill sizes="(max-width: 600px) 40vw, 240px"
      style={{objectFit:"cover"}} priority={eager} loading="eager" />
  </span>;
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
