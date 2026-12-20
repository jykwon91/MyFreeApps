import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GOLD_ITEM_ICON_SIZE } from "../../../constants/wowGold";
import type { ItemNameWeight } from "../../../types/ItemNameWeight";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

interface GoldFarmItemProps {
  item: { id: number; name: string };
  /** The line stresses this item (the cloth that drops): drawn bold, as the website does. */
  isStrong: boolean;
}

/** An item with its icon; a farm that names its item with no id (0) has no sheet to open, so it is the name alone. */
export default function GoldFarmItem({ item, isStrong }: GoldFarmItemProps) {
  const { colors, fontSize } = useTheme();
  const weight: ItemNameWeight = isStrong ? "600" : "400";
  if (item.id > 0) return <ItemNameWithIcon isInline itemId={item.id} name={item.name} size={GOLD_ITEM_ICON_SIZE} weight={weight} />;
  return <Text style={{ fontSize: fontSize.sm, fontWeight: weight, color: colors.foreground }}>{item.name}</Text>;
}
