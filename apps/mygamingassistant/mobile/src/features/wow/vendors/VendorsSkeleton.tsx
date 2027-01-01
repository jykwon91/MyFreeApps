import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { VENDORS_MESSAGES, VENDORS_SKELETON, VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";

/** Stands in for the results: the comparing line and count, a section title, then cards (a vendor, then its items). */
export default function VendorsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={VENDORS_MESSAGES.loading} style={{ gap: spacing.lg }}>
      <View testID={VENDORS_TEST_IDS.comparing}>
        <Skeleton height={fontSize.sm} width="80%" />
      </View>
      <View testID={VENDORS_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="55%" />
      </View>
      <View style={{ gap: spacing.md }} testID={VENDORS_TEST_IDS.section}>
        <Skeleton height={fontSize.lg} width="35%" />
        {Array.from({ length: VENDORS_SKELETON.cards }, (_, card) => (
          <View key={card} style={box} testID={VENDORS_TEST_IDS.card}>
            <View style={{ gap: spacing.xs }} testID={VENDORS_TEST_IDS.vendor}>
              <Skeleton height={fontSize.md} width="60%" />
              <Skeleton height={fontSize.sm} width="45%" />
              <DirectionsLinkSkeleton testID={VENDORS_TEST_IDS.directionsSkeleton} />
            </View>
            {Array.from({ length: VENDORS_SKELETON.picks }, (_, pick) => (
              <View key={pick} style={{ gap: spacing.xs }} testID={VENDORS_TEST_IDS.pick}>
                <Skeleton height={MIN_TOUCH_TARGET} width="70%" />
                <Skeleton height={fontSize.sm} width="85%" />
                <Skeleton height={fontSize.sm} width="40%" />
              </View>
            ))}
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
