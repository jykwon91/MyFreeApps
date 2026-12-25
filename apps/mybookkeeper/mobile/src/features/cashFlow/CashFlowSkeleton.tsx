import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CASH_FLOW_SKELETON_MONTHS, CASH_FLOW_SKELETON_TILES } from "../../constants/cashFlow";
import { HOME_CHART_HEIGHT } from "../../constants/home";

/** Mirrors the loaded body: the note, the totals card, the chart card, then month cards. */
export default function CashFlowSkeleton() {
  const { colors, spacing, radius } = useTheme();
  const card = { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg };
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="cash-flow-skeleton">
      <Skeleton height={14} width="80%" />
      <View style={card} testID="cash-flow-skeleton-totals">
        <Skeleton height={20} width="35%" />
        {CASH_FLOW_SKELETON_TILES.map((tile) => (
          <View key={tile} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="cash-flow-skeleton-total-row">
            <Skeleton height={16} width="35%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
      </View>
      <View style={card} testID="cash-flow-skeleton-chart">
        <Skeleton height={20} width="40%" />
        <Skeleton height={HOME_CHART_HEIGHT} />
      </View>
      {CASH_FLOW_SKELETON_MONTHS.map((month) => (
        <View key={month} style={card} testID="cash-flow-skeleton-month">
          <Skeleton height={20} width="40%" />
          <Skeleton height={14} width="60%" />
          <Skeleton height={14} width="50%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
