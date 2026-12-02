import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MINIMAP_THUMB_SIZE } from "../../constants/mapBoardLayout";
import LineupRowsSkeleton from "./LineupRowsSkeleton";

const SIDE_SWITCH_HEIGHT = 44;

/** The whole map screen while it first loads: the small minimap beside the side switch, the hint line, then lineup rows. */
export default function MapBoardSkeleton() {
  const { spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ padding: spacing.lg, gap: spacing.md }} testID="map-board-skeleton">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton borderRadius={radius.md} height={MINIMAP_THUMB_SIZE} width={MINIMAP_THUMB_SIZE} />
        <View style={{ flex: 1 }}>
          <Skeleton height={SIDE_SWITCH_HEIGHT} />
        </View>
      </View>
      <Skeleton height={fontSize.sm} width="60%" />
      <LineupRowsSkeleton />
    </View>
  );
}
