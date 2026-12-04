import { SEGMENT_LABEL, SEGMENT_ORDER } from "@mygamingassistant/api-client/wow/data/serverStatus/timelineColors";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { STATUS_DOT_SIZE } from "../../../constants/serverStatus";
import { useSegmentColors } from "../../../hooks/useSegmentColors";

/** What the bar colours mean. */
export default function TimelineLegend() {
  const { colors, spacing, fontSize } = useTheme();
  const segmentColors = useSegmentColors();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.lg }}>
      {SEGMENT_ORDER.map((status) => (
        <View key={status} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <View style={{ width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: STATUS_DOT_SIZE / 2, backgroundColor: segmentColors[status] }} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SEGMENT_LABEL[status]}</Text>
        </View>
      ))}
    </View>
  );
}
