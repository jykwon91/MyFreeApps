import { itemIcon, professionIcon, spellIcon } from "../icons/wowIconLookup";
import type { AdviceIcon } from "../../types/advisor/adviceIcon";
import type { WowIconFile } from "../../types/icons/wowIconFile";
import type { WowIcon } from "../../types/icons/wowIcon";

/** The in-game icon an advice card or reference names, from the icon map, or null when the map has none (the placeholder shows). */
export function adviceWowIcon(icon: AdviceIcon, icons: WowIconFile): WowIcon | null {
  if (icon.kind === "item") return itemIcon(icon.itemId, icons);
  if (icon.kind === "spell") return spellIcon(icon.spell, icons);
  return professionIcon(icon.profession, icons);
}
