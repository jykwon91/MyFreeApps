import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { MINIMAP_THUMB_SIZE } from "../../constants/mapBoardLayout";
import LineupSkeletonRows from "./LineupSkeletonRows";

/** The whole map screen while it first loads: the small minimap beside the side switch, the hint line, then lineup rows. */
export default function MapBoardSkeleton() {
  const { spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAP_BOARD_MESSAGES.loading} style={{ padding: spacing.lg, gap: spacing.md }} testID="map-board-skeleton">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton borderRadius={radius.md} height={MINIMAP_THUMB_SIZE} width={MINIMAP_THUMB_SIZE} />
        <View style={{ flex: 1 }}>
          <Skeleton height={MIN_TOUCH_TARGET} />
        </View>
      </View>
      <Skeleton height={MIN_TOUCH_TARGET} testID="map-board-skeleton-round-button" />
      <Skeleton height={fontSize.sm} width="60%" />
      <LineupSkeletonRows />
    </LoadingRegion>
  );
}
