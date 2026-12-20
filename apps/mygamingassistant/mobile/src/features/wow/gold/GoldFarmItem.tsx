import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GOLD_ITEM_ICON_SIZE } from "../../../constants/wowGold";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** An item with its icon; a farm that names its item with no id (0) has no sheet to open, so it is the name alone. */
export default function GoldFarmItem({ item }: { item: { id: number; name: string } }) {
  const { colors, fontSize } = useTheme();
  if (item.id > 0) return <ItemNameWithIcon isInline itemId={item.id} name={item.name} size={GOLD_ITEM_ICON_SIZE} />;
  return <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{item.name}</Text>;
}
