/**
 * `wowIconLookup.ts` over the whole icon map, loaded with whatever imports this: the website's way in.
 * The phone loads the map when a screen needs it (`hooks/useWowIconFile.ts`) and calls the lookups itself.
 */
import { WOW_ICONS } from "../../data/icons/wowIconData";
import type { ItemQuality } from "../../data/itemSlots";
import type { WowIconFile } from "../../types/icons/wowIconFile";
import type { WowIcon } from "../../types/icons/wowIcon";
import type { CraftRecipe } from "../../types/crafting";
import type { GuideProfession } from "../../data/professions/professionPicker";
import * as lookup from "./wowIconLookup";

/** An item's icon and quality, or null when the map has none (the placeholder shows). */
export function itemIcon(itemId: number, icons: WowIconFile = WOW_ICONS): WowIcon | null {
  return lookup.itemIcon(itemId, icons);
}

/** An item's quality, or null when the icon map doesn't have the item. */
export function itemQuality(itemId: number, icons: WowIconFile = WOW_ICONS): ItemQuality | null {
  return lookup.itemQuality(itemId, icons);
}

/** A spell's icon (no quality), or null. */
export function spellIcon(spellId: number, icons: WowIconFile = WOW_ICONS): WowIcon | null {
  return lookup.spellIcon(spellId, icons);
}

/** What a recipe row shows: the item it makes, else (an enchant) its spell. */
export function recipeIcon(recipe: Pick<CraftRecipe, "spell" | "creates">, icons: WowIconFile = WOW_ICONS): WowIcon | null {
  return lookup.recipeIcon(recipe, icons);
}

/** A profession's in-game icon (its SkillLine icon), or null. */
export function professionIcon(profession: GuideProfession, icons: WowIconFile = WOW_ICONS): WowIcon | null {
  return lookup.professionIcon(profession, icons);
}
