import { MIN_TOUCH_TARGET, Skeleton, useScaledFieldHeight, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PHONE_LINKEDIN_MESSAGES as PHONE } from "../../constants/linkedIn";
import { SKELETON_SIZE } from "../../constants/peopleSkeleton";

const ROWS = Array.from({ length: PHONE.skeletonRows }, (_, index) => index);

/** Rows shaped like a search's: its label, then the words and the Search button side by side. */
export default function LinkedInSearchRowsSkeleton() {
  const { radius, spacing } = useTheme();
  const labelHeight = useScaledFieldHeight(SKELETON_SIZE.detailsHeight);
  return (
    <View style={{ gap: spacing.md }}>
      {ROWS.map((row) => (
        <View key={row} style={{ gap: spacing.xs }} testID="linkedin-search-skeleton-row">
          <Skeleton height={labelHeight} testID="linkedin-search-label-skeleton" width="40%" />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} style={{ flex: 1 }} />
            <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width={PHONE.searchButtonMinWidth} />
          </View>
        </View>
      ))}
    </View>
  );
}
