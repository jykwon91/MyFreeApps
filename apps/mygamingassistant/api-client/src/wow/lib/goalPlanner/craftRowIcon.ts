import { itemIcon, professionIcon, spellIcon } from "../icons/wowIconLookup";
import type { PlanCraftRow } from "../../types/goalPlanner/planCraftRow";
import type { WowIconFile } from "../../types/icons/wowIconFile";
import type { WowIcon } from "../../types/icons/wowIcon";

/** A crafting row's picture: what it makes, else the recipe's spell, else its profession. The icon file is passed in: the website's is the whole map, the phone's is the one its screen loaded. */
export function craftRowIcon(row: PlanCraftRow, icons: WowIconFile): WowIcon | null {
  if (row.itemId !== null) return itemIcon(row.itemId, icons);
  if (row.spell !== null) return spellIcon(row.spell, icons);
  return professionIcon(row.profession, icons);
}
