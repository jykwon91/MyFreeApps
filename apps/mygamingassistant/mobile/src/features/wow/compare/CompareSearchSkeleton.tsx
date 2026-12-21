import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { SKELETON_ROW_COUNT } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { COMPARE_ROW_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";

/** Stand-in for the result rows while the item list loads: the same icon, name line and detail line. */
export default function CompareSearchSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={COMPARE_COPY.searchStatusLoading} testID={COMPARE_TEST_IDS.searchSkeleton}>
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <View
          key={index}
          style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}
          testID={COMPARE_TEST_IDS.searchSkeletonRow}
        >
          <Skeleton height={COMPARE_ROW_ICON_SIZE} width={COMPARE_ROW_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="50%" />
            <Skeleton height={fontSize.sm} width="75%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
