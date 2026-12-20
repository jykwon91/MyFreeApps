import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodNameLink from "./FoodNameLink";

/** "Next upgrade at level 45", and the food that is. */
export default function FoodNextUpgrade({ level, pick }: { level: number; pick: FoodPick }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={FOOD_TEST_IDS.nextUpgrade}>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{FOOD_MESSAGES.nextUpgrade(level)}</Text>
      <FoodNameLink food={pick.food} label={`${FOOD_MESSAGES.nextUpgrade(level)}, ${pick.food.name}`} />
    </View>
  );
}
