import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { LINEUP_SKELETON_ROWS, LINEUP_THUMB_HEIGHT, LINEUP_THUMB_WIDTH } from "../../constants/mapBoardLayout";

/** The lineup rows as the screen shows them: a zone heading, then the rows a gap apart. */
export default function LineupSkeletonRows() {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xs }}>
        <Skeleton height={fontSize.sm} width="35%" />
      </View>
      {Array.from({ length: LINEUP_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
          <View style={{ gap: spacing.xs }}>
            <Skeleton height={LINEUP_THUMB_HEIGHT} width={LINEUP_THUMB_WIDTH} />
            <Skeleton height={LINEUP_THUMB_HEIGHT} width={LINEUP_THUMB_WIDTH} />
          </View>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton height={fontSize.md} width="70%" />
            <Skeleton height={fontSize.md} width="40%" />
          </View>
          <Skeleton height={MIN_TOUCH_TARGET} testID="lineup-skeleton-pin" width={MIN_TOUCH_TARGET} />
        </View>
      ))}
    </View>
  );
}
