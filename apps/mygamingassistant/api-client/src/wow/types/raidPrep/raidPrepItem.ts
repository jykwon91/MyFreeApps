import type { CraftingProfession } from "../crafting";

/** A consumable: who makes it, when a profession or cooking does. */
export interface RaidPrepItem {
  name: string;
  craft?: { profession: CraftingProfession; spell: number };
  food?: boolean;
}
