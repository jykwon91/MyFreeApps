import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { foodEffect } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodChips from "./FoodChips";
import FoodNameLink from "./FoodNameLink";
import FoodPriceLine from "./FoodPriceLine";
import FoodSameAs from "./FoodSameAs";

/** One of the next-best foods: its name, what it does for this activity, how to learn it, what it costs and its twins. */
function FoodPickRow({ pick, activity }: { pick: FoodPick; activity: FoodActivity }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const effect = foodEffect(pick, activity);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={FOOD_TEST_IDS.pickRow}>
      <FoodNameLink food={pick.food} label={FOOD_MESSAGES.pickLabel(pick.food.name, effect)} />
      {effect ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{effect}</Text> : null}
      <FoodChips pick={pick} />
      <FoodPriceLine food={pick.food} />
      <FoodSameAs foods={pick.sameAs} />
    </View>
  );
}

export default memo(FoodPickRow);
