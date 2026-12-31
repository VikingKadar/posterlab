import { FRAME_IDS, PACK_IDS, quoteOrder, type OrderSelection } from "@/lib/product";
import { isTrackingEventName, type TrackingEventName } from "@/lib/tracking-events";

export type StudioEvent = TrackingEventName;

// Only these public catalogue codes may appear in the local inspector.
const sceneCodes = [
  "D1", "D2", "D3", "D4", "D5",
  "M1", "M2", "M3", "M4", "M5",
  "C1", "C2", "C3", "C4", "C5",
] as const;

/** A display-only snapshot. Even order_completed represents a simulated purchase. */
export function studioRecord(event: StudioEvent, sceneId: string, selection: OrderSelection) {
  if (!isTrackingEventName(event)) throw new TypeError("Invalid studio event");

  const { frame, pack, digitalBump, digitalOnly = false } = selection;
  if (
    !FRAME_IDS.includes(frame) ||
    !PACK_IDS.includes(pack) ||
    typeof digitalBump !== "boolean" ||
    typeof digitalOnly !== "boolean"
  ) {
    throw new TypeError("Invalid studio selection");
  }

  // Project only the typed options. Never forward a form, file or checkout object.
  const quote = quoteOrder({ frame, pack, digitalBump, digitalOnly });
  return Object.freeze({
    mode: "local_test",
    event,
    scene: sceneCodes.find((code) => code === sceneId) ?? null,
    frame: digitalOnly ? null : quote.selection.frame,
    pack: digitalOnly ? null : quote.selection.pack,
    digital_bump: quote.selection.digitalBump,
    digital_only: digitalOnly,
    currency: quote.currency,
    value: quote.valueDollars,
  } as const);
}
