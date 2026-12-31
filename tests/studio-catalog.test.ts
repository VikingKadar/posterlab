import { describe, expect, it } from "vitest";
import { scenes } from "@/lib/studio-catalog";

describe("studio catalog", () => {
  it("keeps all 15 scene IDs paired with their group and title in display order", () => {
    expect(scenes.map(({ id, group, name }) => [id, group, name])).toEqual([
      ["D1", "pets", "The Gallery"],
      ["D2", "pets", "The Royal"],
      ["D3", "pets", "The Scandinavian"],
      ["D4", "pets", "Watercolor"],
      ["D5", "pets", "The Chef"],
      ["M1", "men", "The King"],
      ["M2", "men", "The Angler"],
      ["M3", "men", "First Tee"],
      ["M4", "men", "Backyard Pitmaster"],
      ["M5", "men", "The Captain"],
      ["C1", "memorial", "Golden Meadow"],
      ["C2", "memorial", "Window Light"],
      ["C3", "memorial", "Angel Wings"],
      ["C4", "memorial", "Starlight Watch"],
      ["C5", "memorial", "Name & Dates"],
    ]);
  });

  it.each(scenes)("$id has concise card copy, photo guidance and alt text", (scene) => {
    expect(scene.blurb.trim()).not.toBe("");
    expect(scene.blurb.trim().split(/\s+/).length).toBeLessThanOrEqual(18);
    expect(scene.photoTip.trim()).not.toBe("");
    expect(scene.alt.trim()).not.toBe("");
  });
});
