import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";

interface GoalPlanStripProps {
  /** The three totals on one line. */
  summary: string;
  onPress: () => void;
}

/** The totals right under the fields you edit, so an edit's effect is seen where it was made; a tap goes to the route. */
export default function GoalPlanStrip({ summary, onPress }: GoalPlanStripProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={GOAL_PLANNER_MESSAGES.stripHint}
      accessibilityLabel={GOAL_PLANNER_MESSAGES.stripLabel(summary)}
      accessibilityRole="button"
      onPress={onPress}
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.primary, backgroundColor: colors.card }}
      testID={GOAL_PLANNER_TEST_IDS.strip}
    >
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOAL_PLANNER_TEXT.planHeading}</Text>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{summary}</Text>
    </Pressable>
  );
}
