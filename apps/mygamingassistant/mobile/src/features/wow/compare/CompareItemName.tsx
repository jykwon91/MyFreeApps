import type { CompareItem } from "@mygamingassistant/api-client/wow/types/compareItem";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

interface CompareItemNameProps {
  item: CompareItem;
  size: GameIconSize;
}

/** A compared item's name: with its icon, opening its details, when it came from the game files; plain words when it was typed in. */
export default function CompareItemName({ item, size }: CompareItemNameProps) {
  const { colors, fontSize } = useTheme();
  if (item.origin) return <ItemNameWithIcon itemId={item.origin.itemId} name={item.name} size={size} />;
  return <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{item.name}</Text>;
}
