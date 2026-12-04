import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SERVER_STATUS_MESSAGES, STATUS_SKELETON_ROWS, TIMELINE_BAR_HEIGHT } from "../../../constants/serverStatus";

/** Stands in for the history: a row per ruleset (name and figure, bar, streak line), the legend and the outage heading. */
export default function UptimeHistorySkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={SERVER_STATUS_MESSAGES.loadingHistory} style={{ gap: spacing.lg }}>
      {Array.from({ length: STATUS_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Skeleton height={fontSize.md} width="35%" />
            <Skeleton height={fontSize.md} width="20%" />
          </View>
          <Skeleton borderRadius={TIMELINE_BAR_HEIGHT / 2} height={TIMELINE_BAR_HEIGHT} />
          <Skeleton height={fontSize.sm} width="45%" />
        </View>
      ))}
      <Skeleton height={fontSize.sm} width="60%" />
      <Skeleton height={fontSize.md} width="65%" />
    </LoadingRegion>
  );
}
