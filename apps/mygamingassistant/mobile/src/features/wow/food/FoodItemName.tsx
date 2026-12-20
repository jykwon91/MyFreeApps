import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { FOOD_ROW_ICON_SIZE } from "../../../constants/wowFood";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";

interface FoodItemNameProps {
  itemId: number;
  name: string;
  /** Said after the name and quality when something beside the link belongs to it. */
  detail?: string;
}

/** An item's icon and its name, which opens its details sheet. */
export default function FoodItemName({ itemId, name, detail }: FoodItemNameProps) {
  const { spacing } = useTheme();
  const icons = useWowIconFile();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <GameIcon icon={icons.status === "ready" ? itemIcon(itemId, icons.data) : null} kind="item" size={FOOD_ROW_ICON_SIZE} />
      <View style={{ flexShrink: 1 }}>
        <ItemNameLink detail={detail} itemId={itemId} name={name} />
      </View>
    </View>
  );
}
