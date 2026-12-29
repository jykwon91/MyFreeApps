import { getSourceColor } from "@mybookkeeper/api-client/utils/calendarSourceColor";
import { View } from "react-native";
import { CALENDAR_SWATCH_SIZE } from "../../constants/calendar";

interface CalendarSourceSwatchProps {
  source: string;
}

/** A source's color, as the website draws it. Only decoration: every place that shows one also names the source in words. */
export default function CalendarSourceSwatch({ source }: CalendarSourceSwatchProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: CALENDAR_SWATCH_SIZE, height: CALENDAR_SWATCH_SIZE, borderRadius: 3, backgroundColor: getSourceColor(source) }}
      testID={`calendar-swatch-${source}`}
    />
  );
}
