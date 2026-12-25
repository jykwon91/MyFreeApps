import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import SkeletonCard from "../moneyViews/SkeletonCard";
import { CASH_FLOW_SKELETON_MONTH_ROWS, CASH_FLOW_SKELETON_MONTHS, CASH_FLOW_SKELETON_TILES } from "../../constants/cashFlow";
import { HOME_CHART_HEIGHT } from "../../constants/home";

/** Mirrors the loaded body: the note, the totals card, the chart card, then ONE months card of month blocks (a heading and four rows each). */
export default function CashFlowSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="cash-flow-skeleton">
      <Skeleton height={14} width="80%" />
      <SkeletonCard testID="cash-flow-skeleton-totals">
        <Skeleton height={20} width="35%" />
        {CASH_FLOW_SKELETON_TILES.map((tile) => (
          <View key={tile} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="cash-flow-skeleton-total-row">
            <Skeleton height={16} width="35%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
      </SkeletonCard>
      <SkeletonCard testID="cash-flow-skeleton-chart">
        <Skeleton height={20} width="40%" />
        <Skeleton height={HOME_CHART_HEIGHT} />
      </SkeletonCard>
      <SkeletonCard testID="cash-flow-skeleton-months">
        <Skeleton height={20} width="40%" />
        {CASH_FLOW_SKELETON_MONTHS.map((month) => (
          <View key={month} style={{ gap: spacing.xs }} testID="cash-flow-skeleton-month">
            <Skeleton height={18} width="40%" />
            {CASH_FLOW_SKELETON_MONTH_ROWS.map((row) => (
              <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="cash-flow-skeleton-month-row">
                <Skeleton height={16} width="35%" />
                <Skeleton height={16} width="30%" />
              </View>
            ))}
          </View>
        ))}
      </SkeletonCard>
    </LoadingRegion>
  );
}
