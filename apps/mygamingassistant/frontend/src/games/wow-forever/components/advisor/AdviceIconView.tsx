import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { itemIcon, professionIcon, spellIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { AdviceIcon } from "@mygamingassistant/api-client/wow/types/advisor/adviceIcon";

function iconOf(icon: AdviceIcon) {
  if (icon.kind === "item") return itemIcon(icon.itemId);
  if (icon.kind === "spell") return spellIcon(icon.spell);
  return professionIcon(icon.profession);
}

/** The icon a card leads with. */
export default function AdviceIconView({ icon }: { icon: AdviceIcon }) {
  return <GameIcon icon={iconOf(icon)} size={40} alt="" thickBorder />;
}
