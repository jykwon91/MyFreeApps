import { CALENDAR_FILTER_SOURCES } from "@mybookkeeper/api-client/constants/calendarFilterSources";
import { getSourceLabel } from "@mybookkeeper/api-client/constants/calendarSources";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CALENDAR_MESSAGES } from "../../constants/calendar";
import CalendarSourceSwatch from "./CalendarSourceSwatch";

/** Each source's color, as on the website. A screen reader hears it once, as one line; it only explains the colors, and the Filters button is what narrows the list. */
export default function CalendarLegend() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={`${CALENDAR_MESSAGES.legend}: ${CALENDAR_FILTER_SOURCES.map(getSourceLabel).join(", ")}`}
      accessible
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.sm }}
      testID="calendar-legend"
    >
      {CALENDAR_FILTER_SOURCES.map((source) => (
        <View key={source} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <CalendarSourceSwatch source={source} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{getSourceLabel(source)}</Text>
        </View>
      ))}
    </View>
  );
}
