import type { TimelineSegment } from "@mygamingassistant/api-client/wow/types/serverStatus/timelineSegment";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TIMELINE_BAR_HEIGHT } from "../../../constants/serverStatus";
import { useSegmentColors } from "../../../hooks/useSegmentColors";

interface TimelineBarProps {
  segments: readonly TimelineSegment[];
  start: number;
  end: number;
  /** Read out in place of the bar. */
  label: string;
}

/** One ruleset's status over the span, oldest on the left. */
export default function TimelineBar({ segments, start, end, label }: TimelineBarProps) {
  const { colors } = useTheme();
  const segmentColors = useSegmentColors();
  const span = end - start;
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="image"
      style={{ flexDirection: "row", height: TIMELINE_BAR_HEIGHT, overflow: "hidden", borderRadius: TIMELINE_BAR_HEIGHT / 2, backgroundColor: colors.muted }}
    >
      {segments.map((segment) => (
        <View key={segment.start} style={{ flexGrow: (segment.end - segment.start) / span, flexBasis: 0, backgroundColor: segmentColors[segment.status] }} />
      ))}
    </View>
  );
}
