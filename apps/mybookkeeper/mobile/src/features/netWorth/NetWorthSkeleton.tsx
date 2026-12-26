import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import SkeletonCard from "../moneyViews/SkeletonCard";
import { NET_WORTH_CHART_HEIGHT, NET_WORTH_SKELETON_GROUPS, NET_WORTH_SKELETON_TILES } from "../../constants/netWorth";

/** Mirrors the loaded screen: the headline card, the history card with its picker and chart, then groups of line cards. */
export default function NetWorthSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="net-worth-skeleton">
      <SkeletonCard gap="sm" testID="net-worth-skeleton-headline">
        <Skeleton height={14} width="30%" />
        <Skeleton height={28} width="55%" />
        {NET_WORTH_SKELETON_TILES.map((tile) => (
          <View key={tile} style={{ gap: spacing.xs }}>
            <Skeleton height={14} width="35%" />
            <Skeleton height={20} width="40%" />
          </View>
        ))}
      </SkeletonCard>
      <SkeletonCard testID="net-worth-skeleton-history">
        <Skeleton height={20} width="35%" />
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={NET_WORTH_CHART_HEIGHT} />
      </SkeletonCard>
      {NET_WORTH_SKELETON_GROUPS.map((rows) => (
        <View key={rows.join()} style={{ gap: spacing.sm }} testID="net-worth-skeleton-group">
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Skeleton height={14} width={96} />
            <Skeleton height={14} width={72} />
          </View>
          {rows.map((row) => (
            <SkeletonCard gap="sm" key={row} padding="md" testID="net-worth-skeleton-row">
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Skeleton height={20} width="45%" />
                <Skeleton height={20} width={80} />
              </View>
              <Skeleton height={14} width="40%" />
            </SkeletonCard>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
