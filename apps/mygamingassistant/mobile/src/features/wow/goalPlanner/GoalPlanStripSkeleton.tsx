import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";

/** The totals strip's place while the first plan is worked out, so the fields below it don't jump when it appears. The route's own outline says it is loading. */
export default function GoalPlanStripSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}
      testID={GOAL_PLANNER_TEST_IDS.stripSkeleton}
    >
      <Skeleton height={fontSize.sm} width="30%" />
      <Skeleton height={fontSize.md} width="85%" />
    </View>
  );
}
