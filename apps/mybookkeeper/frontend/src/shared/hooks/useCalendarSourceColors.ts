import { CALENDAR_SOURCE_PALETTES } from "@mybookkeeper/api-client/constants/calendarSourceColors";
import { getSourceColor } from "@mybookkeeper/api-client/utils/calendarSourceColor";
import type { CalendarSourceColors } from "@/shared/types/calendar/calendar-source-colors";
import { useThemeMode } from "./useThemeMode";

/** The calendar's source fills and label colour for the current light or dark theme. */
export function useCalendarSourceColors(): CalendarSourceColors {
  const mode = useThemeMode();
  return { colorOf: (source) => getSourceColor(source, mode), label: CALENDAR_SOURCE_PALETTES[mode].label };
}
