import { itemIcon, professionIcon, spellIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { AdviceIcon } from "@mygamingassistant/api-client/wow/types/advisor/adviceIcon";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";

export function adviceWowIcon(icon: AdviceIcon): WowIcon | null {
  if (icon.kind === "item") return itemIcon(icon.itemId);
  if (icon.kind === "spell") return spellIcon(icon.spell);
  return professionIcon(icon.profession);
}
