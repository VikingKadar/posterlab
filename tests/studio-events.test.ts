import { describe, expect, it, vi } from "vitest";
import { DEFAULT_ORDER_SELECTION, type OrderSelection } from "@/lib/product";
import { scenes } from "@/lib/studio-catalog";
import { studioRecord, type StudioEvent } from "@/lib/studio-events";
import { TRACKING_EVENT_NAMES } from "@/lib/tracking-events";

describe("local studio events", () => {
  it("only builds a local snapshot for each of the eight canonical names", () => {
    const send = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected request"));
    try {
      expect(TRACKING_EVENT_NAMES).toHaveLength(8);
      for (const event of TRACKING_EVENT_NAMES) {
        const row = studioRecord(event, "D1", DEFAULT_ORDER_SELECTION);
        expect(row.event).toBe(event);
        expect(row.mode).toBe("local_test");
        expect(JSON.parse(JSON.stringify(row))).toEqual(row);
      }
      expect(send).not.toHaveBeenCalled();
    } finally {
      send.mockRestore();
    }
  });

  it("recognizes each of the fifteen approved prototype motifs", () => {
    expect(scenes).toHaveLength(15);
    for (const { id } of scenes) {
      expect(studioRecord("style_selected", id, DEFAULT_ORDER_SELECTION).scene).toBe(id);
    }
  });

  it.each([
    ["single", false, 99],
    ["single", true, 114],
    ["two_pack", false, 149],
    ["two_pack", true, 164],
  ] as const)("uses the product quote for %s with digital=%s", (pack, digitalBump, value) => {
    const row = studioRecord("checkout_started", "D1", { frame: "oak", pack, digitalBump });
    expect(row).toMatchObject({ frame: "oak", pack, digital_bump: digitalBump, currency: "USD", value });
  });

  it("removes physical options from a file-only purchase", () => {
    const row = studioRecord("order_completed", "D1", {
      frame: "oak", pack: "two_pack", digitalBump: true, digitalOnly: true,
    });
    expect(row).toMatchObject({ value: 29, frame: null, pack: null, digital_bump: false, digital_only: true });
  });

  it("never copies extra fields, aliases, serializers or untrusted totals into the log", () => {
    const selection = {
      frame: "black", pack: "single", digitalBump: false, digital_only: true, value: 1,
      email: "private@example.test", photo: "blob:private-photo", sessionId: "cs_test_private",
      toJSON: () => "private",
    } as const;
    expect(JSON.parse(JSON.stringify(studioRecord("order_completed", "D1", selection)))).toEqual({
      mode: "local_test", event: "order_completed", scene: "D1", frame: "black", pack: "single",
      digital_bump: false, digital_only: false, currency: "USD", value: 99,
    });
  });

  it.each(["private@example.test", "https://example.test/a", "blob:photo", "D1?name=Alice", "D1\n", "abc123", "__proto__"])(
    "discards non-catalogue scene %j",
    (scene) => {
      expect(studioRecord("photo_uploaded", scene, DEFAULT_ORDER_SELECTION).scene).toBeNull();
    },
  );

  it("rejects unknown events and invalid runtime values without echoing them", () => {
    expect(() => studioRecord("private@example.test" as StudioEvent, "D1", DEFAULT_ORDER_SELECTION))
      .toThrow("Invalid studio event");
    for (const invalid of [{ frame: "blob:photo" }, { pack: "Alice" }, { digitalBump: "true" }, { digitalOnly: "1" }]) {
      const selection = { ...DEFAULT_ORDER_SELECTION, ...invalid } as OrderSelection;
      expect(() => studioRecord("variant_changed", "D1", selection)).toThrow("Invalid studio selection");
    }
  });
});
