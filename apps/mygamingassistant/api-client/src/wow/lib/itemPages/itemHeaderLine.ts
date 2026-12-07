import { QUALITY_LABELS } from "../../data/itemQualityStyles";
import { SLOT_LABELS } from "../../data/itemSlots";
import type { ClientItem } from "../../types/clientItem";

/** "Epic · Trinket · item level 58 · requires level 52" — under an item page's name. */
export function itemHeaderLine(item: Pick<ClientItem, "quality" | "slot" | "itemType" | "itemLevel" | "requiredLevel">): string {
  const slot = item.itemType ? `${SLOT_LABELS[item.slot]}, ${item.itemType}` : SLOT_LABELS[item.slot];
  const parts = [QUALITY_LABELS[item.quality], slot, `item level ${item.itemLevel}`];
  if (item.requiredLevel > 0) parts.push(`requires level ${item.requiredLevel}`);
  return parts.join(" · ");
}
