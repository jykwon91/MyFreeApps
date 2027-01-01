import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { WOW_ICONS } from "@mygamingassistant/api-client/wow/data/icons/wowIconData";
import { adviceWowIcon } from "@mygamingassistant/api-client/wow/lib/advisor/adviceWowIcon";
import type { AdviceIcon } from "@mygamingassistant/api-client/wow/types/advisor/adviceIcon";

/** The icon a card leads with. */
export default function AdviceIconView({ icon }: { icon: AdviceIcon }) {
  return <GameIcon icon={adviceWowIcon(icon, WOW_ICONS)} kind={icon.kind} size={40} alt="" thickBorder />;
}
