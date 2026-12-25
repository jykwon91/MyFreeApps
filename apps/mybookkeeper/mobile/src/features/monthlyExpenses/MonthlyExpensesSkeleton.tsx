import { MONTHLY_EXPENSES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MONTHLY_EXPENSES_SKELETON_CATEGORIES, MONTHLY_EXPENSES_SKELETON_MONTHS, MONTHLY_EXPENSES_SKELETON_TOTALS } from "../../constants/monthlyExpenses";

/** Mirrors the loaded body: the note, the totals card (two untitled rows), then the breakdown and month cards. */
export default function MonthlyExpensesSkeleton() {
  const { colors, spacing, radius } = useTheme();
  const card = { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg };
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="monthly-expenses-skeleton">
      <Skeleton height={14} width="80%" />
      <View style={card} testID="monthly-expenses-skeleton-totals">
        {MONTHLY_EXPENSES_SKELETON_TOTALS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="monthly-expenses-skeleton-total-row">
            <Skeleton height={16} width="40%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
      </View>
      <View style={card} testID="monthly-expenses-skeleton-breakdown">
        <Skeleton height={20} width="40%" />
        {MONTHLY_EXPENSES_SKELETON_CATEGORIES.map((row) => (
          <View key={row} style={{ gap: spacing.xs }} testID="monthly-expenses-skeleton-category">
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton height={16} width="40%" />
              <Skeleton height={16} width="25%" />
            </View>
            <Skeleton height={6} />
          </View>
        ))}
      </View>
      <View style={card} testID="monthly-expenses-skeleton-months">
        <Skeleton height={20} width="35%" />
        {MONTHLY_EXPENSES_SKELETON_MONTHS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="monthly-expenses-skeleton-month">
            <Skeleton height={16} width="40%" />
            <Skeleton height={16} width="25%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
