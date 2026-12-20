import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { foodEffect } from "@mygamingassistant/api-client/wow/food/foodText";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodChips from "./FoodChips";
import FoodNameLink from "./FoodNameLink";
import FoodPriceLine from "./FoodPriceLine";

interface FoodTrainTargetProps {
  pick: FoodPick;
  cookingSkill: number;
  activity: FoodActivity;
}

/** Something better than the top pick that your Cooking skill can't make yet. */
export default function FoodTrainTarget({ pick, cookingSkill, activity }: FoodTrainTargetProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const effect = foodEffect(pick, activity);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={FOOD_TEST_IDS.trainTarget}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {FOOD_MESSAGES.trainHeading}
      </Text>
      <FoodNameLink food={pick.food} label={FOOD_MESSAGES.pickLabel(pick.food.name, effect)} />
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {effect ? `${effect} ` : ""}
        {FOOD_MESSAGES.trainLine(cookingSkill)}
      </Text>
      <FoodChips pick={pick} />
      <FoodPriceLine food={pick.food} />
    </View>
  );
}
