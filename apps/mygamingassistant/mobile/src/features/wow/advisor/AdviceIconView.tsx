import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { adviceWowIcon } from "@mygamingassistant/api-client/wow/lib/advisor/adviceWowIcon";
import type { AdviceIcon } from "@mygamingassistant/api-client/wow/types/advisor/adviceIcon";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import GameIcon from "../shared/GameIcon";

/** The icon a card or a reference leads with; a placeholder until the icon map has loaded. */
export default function AdviceIconView({ icon, size }: { icon: AdviceIcon; size: GameIconSize }) {
  const icons = useWowIconFile();
  return <GameIcon icon={icons.status === "ready" ? adviceWowIcon(icon, icons.data) : null} kind={icon.kind} size={size} />;
}
