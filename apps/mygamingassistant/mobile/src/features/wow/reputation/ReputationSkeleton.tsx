import { REPUTATION_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_ROWS_PER_SKELETON_CARD, REPUTATION_TEST_IDS } from "../../../constants/wowReputation";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";

/** Stands in for the page below the About row: the filters card, a count, then faction cards (name, how to earn it, reward rows). */
export default function ReputationSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={REPUTATION_MESSAGES.loading} style={{ gap: spacing.lg }}>
      <View style={{ ...box, padding: spacing.lg }} testID={REPUTATION_TEST_IDS.filters}>
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={REPUTATION_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="45%" />
      </View>
      {Array.from({ length: REPUTATION_SKELETON_CARDS }, (_, card) => (
        <View key={card} style={box} testID={REPUTATION_TEST_IDS.faction}>
          <Skeleton height={fontSize.lg} width="50%" />
          <View testID={REPUTATION_TEST_IDS.earn}>
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
          {Array.from({ length: REPUTATION_ROWS_PER_SKELETON_CARD }, (_, row) => (
            <View key={row} style={{ gap: spacing.xs }} testID={REPUTATION_TEST_IDS.reward}>
              <Skeleton height={MIN_TOUCH_TARGET} width="65%" />
              <Skeleton height={fontSize.sm} width="40%" />
              <Skeleton height={fontSize.sm} width="70%" />
              <DirectionsLinkSkeleton testID={REPUTATION_TEST_IDS.directionsSkeleton} />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
