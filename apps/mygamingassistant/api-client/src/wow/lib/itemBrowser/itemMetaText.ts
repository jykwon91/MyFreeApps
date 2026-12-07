import { SLOT_LABELS } from "../../data/itemSlots";
import type { ItemIndexEntry } from "../../types/itemBrowser/itemIndexEntry";

/** "Head, Plate" (or just the slot when the game prints no type). */
export function itemSlotText(item: ItemIndexEntry): string {
  return item.itemType ? `${SLOT_LABELS[item.slot]}, ${item.itemType}` : SLOT_LABELS[item.slot];
}

/** ["Item level 58", "Requires level 52"] — the requirement left out when there's none. */
export function itemLevelParts(item: ItemIndexEntry): string[] {
  const parts = [`Item level ${item.itemLevel}`];
  if (item.requiredLevel > 0) parts.push(`Requires level ${item.requiredLevel}`);
  return parts;
}

/** "Item level 58 · Requires level 52". */
export function itemLevelText(item: ItemIndexEntry): string {
  return itemLevelParts(item).join(" · ");
}
