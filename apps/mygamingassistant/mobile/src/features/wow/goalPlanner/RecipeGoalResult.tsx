import { PLANNER_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import Plus from "lucide-react-native/icons/plus";
import { Pressable, Text, View } from "react-native";
import { GOAL_PLANNER_ADDED_OPACITY, GOAL_PLANNER_ICON_SIZE, GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import GameIcon from "../shared/GameIcon";

interface RecipeGoalResultProps {
  entry: RecipeEntry;
  added: boolean;
  onAdd: () => void;
}

/** A search result: the recipe, its profession and skill; a tap adds it to the plan. Its spoken name is the same added or not. */
export default function RecipeGoalResult({ entry, added, onAdd }: RecipeGoalResultProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const profession = PLANNER_PROFESSION_LABELS[entry.profession];
  const Mark = added ? Check : Plus;
  return (
    <Pressable
      accessibilityHint={added ? GOAL_PLANNER_MESSAGES.recipeAdded : GOAL_PLANNER_MESSAGES.recipeAddHint}
      accessibilityLabel={GOAL_PLANNER_MESSAGES.recipeResultLabel(entry.name, profession, entry.skill)}
      accessibilityRole="button"
      accessibilityState={{ disabled: added }}
      disabled={added}
      onPress={onAdd}
      style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background, opacity: added ? GOAL_PLANNER_ADDED_OPACITY : 1 }}
      testID={GOAL_PLANNER_TEST_IDS.recipeResult}
    >
      <GameIcon icon={entry.icon} kind="recipe" size={GOAL_PLANNER_ICON_SIZE.row} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{entry.name}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${profession} ${entry.skill}`}</Text>
      </View>
      <Mark color={colors.mutedForeground} size={fontSize.lg} />
    </Pressable>
  );
}
