import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { adviceWowIcon } from "@/games/wow-forever/components/advisor/adviceWowIcon";
import type { AdviceIcon } from "@mygamingassistant/api-client/wow/types/advisor/adviceIcon";

/** The icon a card leads with. */
export default function AdviceIconView({ icon }: { icon: AdviceIcon }) {
  return <GameIcon icon={adviceWowIcon(icon)} kind={icon.kind} size={40} alt="" thickBorder />;
}
