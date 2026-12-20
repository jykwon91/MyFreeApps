import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { FOOD_ROW_ICON_SIZE } from "../../../constants/wowFood";

/** An item's icon and name, as the card rows of the picker's loading outline show them. */
export default function FoodNameRowSkeleton() {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <Skeleton height={FOOD_ROW_ICON_SIZE} width={FOOD_ROW_ICON_SIZE} />
      <View style={{ flex: 1 }}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
    </View>
  );
}
