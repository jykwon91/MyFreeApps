import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { LINEUP_SKELETON_ROWS, LINEUP_THUMB_HEIGHT, LINEUP_THUMB_WIDTH } from "../../constants/mapBoardLayout";

/** The lineup rows, as the screen shows them while a filter loads: a zone heading, then the rows a gap apart. */
export default function LineupRowsSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAP_BOARD_MESSAGES.loading} style={{ gap: spacing.md }}>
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
        </View>
      ))}
    </LoadingRegion>
  );
}
