import type { FoodActivity } from "@mygamingassistant/api-client/wow/food/foodActivities";
import type { FoodPick } from "@mygamingassistant/api-client/wow/food/rankFoods";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_RUNNERS_UP, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodPickRow from "./FoodPickRow";

/** The next-best foods: three at first, up to eight on "Show more". */
export default function FoodRunnersUp({ picks, activity }: { picks: readonly FoodPick[]; activity: FoodActivity }) {
  const { colors, spacing, fontSize } = useTheme();
  const [isExpanded, setIsExpanded] = useState(false);
  const shown = picks.slice(0, isExpanded ? FOOD_RUNNERS_UP.more : FOOD_RUNNERS_UP.first);
  // The button goes when pressed, so what it added is said.
  useAnnouncement(isExpanded ? FOOD_MESSAGES.showingMore(shown.length - FOOD_RUNNERS_UP.first) : undefined, "polite");
  if (picks.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={FOOD_TEST_IDS.runnersUp}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {FOOD_MESSAGES.alsoGood}
      </Text>
      {shown.map((pick) => (
        <FoodPickRow activity={activity} key={pick.food.id} pick={pick} />
      ))}
      {!isExpanded && picks.length > FOOD_RUNNERS_UP.first ? (
        <LoadingButton onPress={() => setIsExpanded(true)} variant="secondary">
          {FOOD_MESSAGES.showMore}
        </LoadingButton>
      ) : null}
    </View>
  );
}
