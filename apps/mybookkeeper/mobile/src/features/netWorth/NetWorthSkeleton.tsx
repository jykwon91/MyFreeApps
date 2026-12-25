import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { NET_WORTH_CHART_HEIGHT, NET_WORTH_SKELETON_GROUPS, NET_WORTH_SKELETON_TILES } from "../../constants/netWorth";

/** Mirrors the loaded screen: the headline card, the history card with its picker and chart, then groups of line cards. */
export default function NetWorthSkeleton() {
  const { colors, spacing, radius } = useTheme();
  const card = { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md };
  return (
    <LoadingRegion label={MSG.loading} style={{ gap: spacing.md }} testID="net-worth-skeleton">
      <View style={[card, { padding: spacing.lg }]} testID="net-worth-skeleton-headline">
        <Skeleton height={14} width="30%" />
        <Skeleton height={28} width="55%" />
        {NET_WORTH_SKELETON_TILES.map((tile) => (
          <View key={tile} style={{ gap: spacing.xs }}>
            <Skeleton height={14} width="35%" />
            <Skeleton height={20} width="40%" />
          </View>
        ))}
      </View>
      <View style={[card, { padding: spacing.lg }]} testID="net-worth-skeleton-history">
        <Skeleton height={20} width="35%" />
        <Skeleton height={44} />
        <Skeleton height={NET_WORTH_CHART_HEIGHT} />
      </View>
      {NET_WORTH_SKELETON_GROUPS.map((rows) => (
        <View key={rows.join()} style={{ gap: spacing.sm }} testID="net-worth-skeleton-group">
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Skeleton height={14} width={96} />
            <Skeleton height={14} width={72} />
          </View>
          {rows.map((row) => (
            <View key={row} style={card} testID="net-worth-skeleton-row">
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Skeleton height={20} width="45%" />
                <Skeleton height={20} width={80} />
              </View>
              <Skeleton height={14} width="40%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
