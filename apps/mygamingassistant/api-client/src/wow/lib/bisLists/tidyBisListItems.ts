import type { BisSlotId } from "../../data/bisLists/bisSlots";
import type { WowClassId } from "../../data/classes";
import { bisSlotsFor } from "./bisSlotFit";
import { clashingSlots } from "./placeBisItem";
import type { BisListItems } from "../../types/bisLists/bisListItems";

/**
 * Only the rows a class's list has, and never a two-hander alongside a
 * one-hand row: the two-hander wins (it comes first in character-sheet order).
 */
export function tidyBisListItems(items: BisListItems, classId: WowClassId): BisListItems {
  const kept: Partial<Record<BisSlotId, number>> = {};
  for (const { id: slot } of bisSlotsFor(classId)) {
    const itemId = items[slot];
    if (itemId === undefined || clashingSlots(slot).some((s) => kept[s] !== undefined)) continue;
    kept[slot] = itemId;
  }
  return kept;
}
