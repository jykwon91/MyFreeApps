import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { LINEUP_THUMB_HEIGHT, LINEUP_THUMB_WIDTH } from "../../constants/mapBoardLayout";

/** One lineup row while it loads: the two stills and two lines, as LineupRow draws them. */
export default function PackageLineupSkeletonRow() {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
      <View style={{ gap: spacing.xs }}>
        <Skeleton height={LINEUP_THUMB_HEIGHT} width={LINEUP_THUMB_WIDTH} />
        <Skeleton height={LINEUP_THUMB_HEIGHT} width={LINEUP_THUMB_WIDTH} />
      </View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={fontSize.md} width="40%" />
      </View>
    </View>
  );
}
