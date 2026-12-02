import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { LINEUP_DETAIL_MESSAGES, LINEUP_PANE_ASPECT_RATIO, LINEUP_SKELETON_CHIP_WIDTH, LINEUP_SKELETON_CHIPS, LINEUP_SKELETON_PANES } from "../../constants/lineupDetail";

/** The lineup screen while it first loads: the heading and its chips, then the four panes. */
export default function LineupDetailSkeleton() {
  const { spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={LINEUP_DETAIL_MESSAGES.loading} style={{ padding: spacing.lg, gap: spacing.md }} testID="lineup-skeleton">
      <Skeleton height={fontSize.lg} width="70%" />
      <Skeleton height={fontSize.sm} width="45%" />
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        {Array.from({ length: LINEUP_SKELETON_CHIPS }, (_, index) => (
          <Skeleton borderRadius={radius.md} height={fontSize.lg + spacing.xs} key={index} width={LINEUP_SKELETON_CHIP_WIDTH} />
        ))}
      </View>
      {Array.from({ length: LINEUP_SKELETON_PANES }, (_, index) => (
        <Skeleton borderRadius={radius.md} height="auto" key={index} style={{ aspectRatio: LINEUP_PANE_ASPECT_RATIO }} />
      ))}
    </LoadingRegion>
  );
}
