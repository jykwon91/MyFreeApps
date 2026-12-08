import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RARES_MESSAGES, RARES_SKELETON_CARDS, RARES_TEST_IDS } from "../../../constants/wowRares";

/** Stands in for the page below the About row: the zone row, the filter bar, the macros row, a count, then rare cards (name, tags, place, /target line, buttons, tick). */
export default function RaresSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={RARES_MESSAGES.loading} style={{ gap: spacing.md }}>
      <View testID={RARES_TEST_IDS.zone}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={RARES_TEST_IDS.filterBar}>
        <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
      </View>
      <View testID={RARES_TEST_IDS.macros}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={RARES_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="45%" />
      </View>
      {Array.from({ length: RARES_SKELETON_CARDS }, (_, index) => (
        <View key={index} style={box} testID={RARES_TEST_IDS.card}>
          <Skeleton height={fontSize.lg} width="55%" />
          <Skeleton height={fontSize.sm} width="70%" />
          <Skeleton height={fontSize.md} width="60%" />
          <Skeleton height={MIN_TOUCH_TARGET} />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Skeleton height={MIN_TOUCH_TARGET} width="48%" />
            <Skeleton height={MIN_TOUCH_TARGET} width="48%" />
          </View>
          <Skeleton height={fontSize.md} width="30%" />
          <Skeleton height={MIN_TOUCH_TARGET} width="80%" />
          <View testID={RARES_TEST_IDS.seen}>
            <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
