import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GOAL_PLANNER_ICON_SIZE, GOAL_PLANNER_MESSAGES, GOAL_PLANNER_SKELETON, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";

/** The route's shape while its data loads: the three totals, a trip's title, stop cards, a crafting list and the shopping list. One LoadingRegion for all of it. */
export default function GoalPlanSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border } as const;
  return (
    <LoadingRegion label={GOAL_PLANNER_MESSAGES.loadingPlan} style={{ gap: spacing.md }} testID={GOAL_PLANNER_TEST_IDS.skeleton}>
      {Array.from({ length: GOAL_PLANNER_SKELETON.tiles }, (_, index) => (
        <View key={`tile-${index}`} style={box}>
          <Skeleton height={fontSize.sm} width="30%" />
          <Skeleton height={fontSize.lg} width="50%" />
          <Skeleton height={fontSize.sm} width="70%" />
        </View>
      ))}
      <Skeleton height={fontSize.lg} width="30%" />
      <Skeleton height={fontSize.sm} width="55%" />
      {Array.from({ length: GOAL_PLANNER_SKELETON.stops }, (_, index) => (
        <View key={`stop-${index}`} style={box}>
          <Skeleton height={fontSize.sm} width="60%" />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Skeleton height={GOAL_PLANNER_ICON_SIZE.profession} width={GOAL_PLANNER_ICON_SIZE.profession} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={fontSize.md} width="70%" />
              <Skeleton height={fontSize.sm} width="85%" />
              <Skeleton height={fontSize.sm} width="50%" />
            </View>
          </View>
        </View>
      ))}
      <View style={box}>
        <Skeleton height={fontSize.sm} width="25%" />
        {Array.from({ length: GOAL_PLANNER_SKELETON.craftRows }, (_, index) => (
          <View key={`craft-${index}`} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Skeleton height={GOAL_PLANNER_ICON_SIZE.row} width={GOAL_PLANNER_ICON_SIZE.row} />
            <Skeleton height={fontSize.md} width="65%" />
          </View>
        ))}
      </View>
      <View style={box}>
        <Skeleton height={fontSize.md} width="40%" />
      </View>
    </LoadingRegion>
  );
}
