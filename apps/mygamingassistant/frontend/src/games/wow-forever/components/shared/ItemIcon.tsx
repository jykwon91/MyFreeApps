import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";

interface ItemIconProps {
  itemId: number;
  size?: GameIconSize;
}

/** An item's icon, decorative, sitting inline right before its printed name. */
export default function ItemIcon({ itemId, size = 16 }: ItemIconProps) {
  return <GameIcon icon={itemIcon(itemId)} kind="item" size={size} alt="" className="mr-1.5 -mt-0.5" />;
}
