import { MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SKELETON_CHIP_WIDTH } from "../../constants/entryRow";
import { TEST_IDS } from "../../constants/testIds";

interface EntryRowsSkeletonProps {
  rows: number;
}

/** Stands in for note rows while they load: a line of words and a chip each, as a row is drawn. */
export default function EntryRowsSkeleton({ rows }: EntryRowsSkeletonProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={TEST_IDS.rowsSkeleton}>
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <TextLineSkeleton fontSize={fontSize.md} width="80%" />
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
            <Skeleton height={fontSize.xl} width={SKELETON_CHIP_WIDTH} />
          </View>
        </View>
      ))}
    </View>
  );
}
