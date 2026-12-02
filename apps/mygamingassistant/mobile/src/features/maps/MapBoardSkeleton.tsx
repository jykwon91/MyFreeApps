import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import LineupRowsSkeleton from "./LineupRowsSkeleton";

/** The whole map screen while it first loads: minimap, side switch, then lineup rows. */
export default function MapBoardSkeleton() {
  const { spacing, radius } = useTheme();
  return (
    <View style={{ padding: spacing.lg, gap: spacing.lg }} testID="map-board-skeleton">
      <Skeleton borderRadius={radius.md} height={240} />
      <Skeleton height={44} />
      <LineupRowsSkeleton />
    </View>
  );
}
