import { BIS_SLOTS, ONE_HAND_SLOTS, TWO_HAND_SLOT, type BisSlotId } from "../../data/bisLists/bisSlots";

const WEAPONS = "weapons";

/**
 * The rows a later list must fill, all with items you have, before it replaces an earlier list's row: both
 * rings, both trinkets, the weapons (a two-hander or a main hand plus an off hand), or the slot itself.
 */
export function bisAddonSlotGroup(slot: BisSlotId): string {
  if (slot === TWO_HAND_SLOT || ONE_HAND_SLOTS.includes(slot)) return WEAPONS;
  return BIS_SLOTS.find((s) => s.id === slot)?.groupId ?? slot;
}
