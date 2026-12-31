import type { OrderSelection } from "@/lib/product";

type Choice = Pick<OrderSelection,"frame"> | Pick<OrderSelection,"pack"> |
  Pick<OrderSelection,"digitalBump"> | { digitalOnly: boolean };

/** A physical control is always an explicit switch away from a file-only gift.
 * Retain the last frame and pack for switching back, never auto-select a file add-on. */
export function previewChoice(previous: OrderSelection, choice: Choice): OrderSelection {
  if ("digitalOnly" in choice && choice.digitalOnly) {
    return { ...previous, digitalOnly: true, digitalBump: false };
  }
  return { ...previous, ...choice, digitalOnly: false };
}
