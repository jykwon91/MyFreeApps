import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { foodEffect, whyLine } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodChips from "./FoodChips";
import FoodNameLink from "./FoodNameLink";
import FoodPriceLine from "./FoodPriceLine";
import FoodSameAs from "./FoodSameAs";

interface FoodTopPickProps {
  pick: FoodPick;
  activity: FoodActivity;
  /** "a level 35 Warrior": who it's best for. */
  who: string;
}

/** The answer: what to cook, and one line on why. */
export default function FoodTopPick({ pick, activity, who }: FoodTopPickProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 2, borderRadius: radius.md, borderColor: colors.primary, backgroundColor: colors.card }}
      testID={FOOD_TEST_IDS.topPick}
    >
      <Text style={{ fontSize: fontSize.xs, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: colors.primary }}>{FOOD_MESSAGES.bestPickTag}</Text>
      <FoodNameLink food={pick.food} isLarge label={FOOD_MESSAGES.pickLabel(`${FOOD_MESSAGES.bestPickTag}, ${pick.food.name}`, foodEffect(pick, activity))} />
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{whyLine(pick, activity, who)}</Text>
      <FoodChips pick={pick} />
      <FoodPriceLine food={pick.food} />
      <FoodSameAs foods={pick.sameAs} />
    </View>
  );
}
