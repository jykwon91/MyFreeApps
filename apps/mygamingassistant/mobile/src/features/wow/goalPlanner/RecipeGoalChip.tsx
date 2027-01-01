import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { Pressable, View } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import RecipeNameLink from "../professions/RecipeNameLink";

interface RecipeGoalChipProps {
  entry: RecipeEntry;
  onRemove: () => void;
}

/** A recipe on the plan: its name opens it on the Recipes screen, and the cross beside it takes it off (two separate touch targets). */
export default function RecipeGoalChip({ entry, onRemove }: RecipeGoalChipProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }}
      testID={GOAL_PLANNER_TEST_IDS.recipeChip}
    >
      <RecipeNameLink icon={entry.icon} name={entry.name} profession={entry.profession} quality={entry.makes?.quality} />
      <Pressable
        accessibilityLabel={GOAL_PLANNER_MESSAGES.removeLabel(entry.name)}
        accessibilityRole="button"
        onPress={onRemove}
        style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
      >
        <X color={colors.mutedForeground} size={fontSize.lg} />
      </Pressable>
    </View>
  );
}
