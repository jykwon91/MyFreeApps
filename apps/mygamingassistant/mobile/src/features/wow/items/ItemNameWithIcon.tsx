import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import GameIcon from "../shared/GameIcon";
import ItemNameLink from "./ItemNameLink";

interface ItemNameWithIconProps {
  itemId: number;
  name: string;
  size: GameIconSize;
}

/** An item's icon beside its name, which opens the item's details. The icon is a placeholder until the icon map has loaded. */
export default function ItemNameWithIcon({ itemId, name, size }: ItemNameWithIconProps) {
  const { spacing } = useTheme();
  const icons = useWowIconFile();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={icons.status === "ready" ? itemIcon(itemId, icons.data) : null} kind="item" size={size} />
      <View style={{ flex: 1 }}>
        <ItemNameLink itemId={itemId} name={name} />
      </View>
    </View>
  );
}
