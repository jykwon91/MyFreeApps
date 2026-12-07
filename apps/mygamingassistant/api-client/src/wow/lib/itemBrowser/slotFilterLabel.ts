import { SLOT_FILTER_HINT } from "../../data/itemBrowser/itemBrowserConfig";
import { SLOT_LABELS, type ItemSlot } from "../../data/itemSlots";

/** A slot chip's words: "Back", or "One-hand (weapon)" where the slot alone doesn't say which items it holds. */
export function slotFilterLabel(slot: ItemSlot): string {
  const hint = SLOT_FILTER_HINT[slot];
  return hint ? `${SLOT_LABELS[slot]} (${hint})` : SLOT_LABELS[slot];
}
