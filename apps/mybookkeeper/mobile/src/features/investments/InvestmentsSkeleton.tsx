import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { INVESTMENTS_SKELETON_ALLOCATION_ROWS, INVESTMENTS_SKELETON_HOLDING_ROWS, INVESTMENTS_SKELETON_TOTAL_ROWS } from "../../constants/investments";
import SkeletonCard from "../moneyViews/SkeletonCard";

/** Mirrors the loaded body: the totals card (a row per figure, then the note), the by-type card (name and amount, a line, a bar) and the holdings card (name and amount, two lines). */
export default function InvestmentsSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.lg }} testID="investments-skeleton">
      <SkeletonCard testID="investments-skeleton-totals">
        <Skeleton height={20} width="30%" />
        {INVESTMENTS_SKELETON_TOTAL_ROWS.map((row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }} testID="investments-skeleton-total-row">
            <Skeleton height={16} width="35%" />
            <Skeleton height={16} width="30%" />
          </View>
        ))}
        <Skeleton height={12} width="70%" />
      </SkeletonCard>
      <SkeletonCard testID="investments-skeleton-allocation">
        <Skeleton height={20} width="30%" />
        {INVESTMENTS_SKELETON_ALLOCATION_ROWS.map((row) => (
          <View key={row} style={{ gap: spacing.xs }} testID="investments-skeleton-allocation-row">
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton height={16} width="35%" />
              <Skeleton height={16} width="25%" />
            </View>
            <Skeleton height={12} width="60%" />
            <Skeleton height={6} />
          </View>
        ))}
      </SkeletonCard>
      <SkeletonCard testID="investments-skeleton-holdings">
        <Skeleton height={20} width="30%" />
        {INVESTMENTS_SKELETON_HOLDING_ROWS.map((row) => (
          <View key={row} style={{ gap: spacing.xs }} testID="investments-skeleton-holding-row">
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton height={16} width="30%" />
              <Skeleton height={16} width="25%" />
            </View>
            <Skeleton height={12} width="70%" />
            <Skeleton height={12} width="55%" />
            <Skeleton height={14} width="15%" />
          </View>
        ))}
      </SkeletonCard>
    </LoadingRegion>
  );
}
