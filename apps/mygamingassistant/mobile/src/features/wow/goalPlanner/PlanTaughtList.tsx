import { taughtCountText } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import { spellIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { TaughtRecipe } from "@mygamingassistant/api-client/wow/types/goalPlanner/taughtRecipe";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOAL_PLANNER_ICON_SIZE, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import Disclosure from "../shared/Disclosure";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

/** The trainer recipes the route uses that this visit opens, folded under a count. */
export default function PlanTaughtList({ recipes }: { recipes: readonly TaughtRecipe[] }) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  if (!recipes.length) return null;
  return (
    <View testID={GOAL_PLANNER_TEST_IDS.taught}>
      <Disclosure label={taughtCountText(recipes.length)}>
        <View style={{ gap: spacing.xs }}>
          {recipes.map((recipe) => (
            <View key={recipe.spell} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <GameIcon icon={icons ? spellIcon(recipe.spell, icons) : null} kind="spell" size={GOAL_PLANNER_ICON_SIZE.taught} />
              <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{recipe.name}</Text>
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{recipe.skill}</Text>
            </View>
          ))}
        </View>
      </Disclosure>
    </View>
  );
}
