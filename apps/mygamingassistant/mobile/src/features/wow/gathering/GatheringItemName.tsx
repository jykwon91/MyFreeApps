import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { GATHERING_ICON_SIZE } from "../../../constants/wowGathering";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface GatheringItemNameProps {
  itemId: number;
  name: string;
  size?: GameIconSize;
  /** Printed after the name, on the same line (a colour, "needs 150"). */
  children?: ReactNode;
}

/** An item's icon and name: an ore, a herb or a leather. */
export default function GatheringItemName({ itemId, name, size = GATHERING_ICON_SIZE, children }: GatheringItemNameProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={icons ? itemIcon(itemId, icons) : null} kind="item" size={size} />
      <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{name}</Text>
      {children}
    </View>
  );
}
