import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BUDGET_SKELETON_CATEGORY_ROWS, BUDGET_SKELETON_TOTAL_ROWS } from "../../constants/budget";
import SkeletonCard from "../moneyViews/SkeletonCard";

/** Mirrors the loaded body: the totals card (rows, then the bar), the categories card (name and amount, a line, a bar and the action per row), then the note. */
export default function BudgetSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.lg }} testID="budget-skeleton">
      <SkeletonCard testID="budget-skeleton-totals">
        <Skeleton height={20} width="30%" />
        {BUDGET_SKELETON_TOTAL_ROWS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="budget-skeleton-total-row">
            <Skeleton height={16} width="35%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
        <Skeleton height={6} />
      </SkeletonCard>
      <SkeletonCard testID="budget-skeleton-categories">
        <Skeleton height={20} width="35%" />
        {BUDGET_SKELETON_CATEGORY_ROWS.map((row) => (
          <View key={row} style={{ gap: spacing.xs }} testID="budget-skeleton-line-row">
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton height={16} width="40%" />
              <Skeleton height={16} width="25%" />
            </View>
            <Skeleton height={12} width="70%" />
            <Skeleton height={6} />
            <Skeleton height={14} width="15%" />
          </View>
        ))}
      </SkeletonCard>
      <Skeleton height={12} width="90%" />
    </LoadingRegion>
  );
}
