import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GOLD_MESSAGES, GOLD_SKELETON, GOLD_TEST_IDS } from "../../../constants/wowGold";

/** Stands in for the farm cards: a title, the place, the rate with its basis line, the lines, then the Directions link. */
export default function GoldFarmsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={GOLD_MESSAGES.farmsLoading} style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.farmSkeleton}>
      {Array.from({ length: GOLD_SKELETON.farms }, (_, card) => (
        <View key={card} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOLD_TEST_IDS.farmSkeletonCard}>
          <View style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="55%" />
            <Skeleton height={fontSize.sm} width="85%" />
          </View>
          <View style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.lg} width="35%" />
            <Skeleton height={fontSize.sm} width="60%" />
          </View>
          {Array.from({ length: GOLD_SKELETON.farmLines }, (_line, line) => (
            <Skeleton height={fontSize.sm} key={line} width="90%" />
          ))}
          <View testID={GOLD_TEST_IDS.directionsSkeleton}>
            <Skeleton height={MIN_TOUCH_TARGET} width="45%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
