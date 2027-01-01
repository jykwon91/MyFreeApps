import { CALENDAR_SOURCE_PALETTES } from "../constants/calendarSourceColors";
import type { CalendarThemeMode } from "../types/calendar/calendar-theme-mode";

/** The fill a source is drawn with in a theme, on the website's calendar and the phone's. */
export function getSourceColor(source: string, mode: CalendarThemeMode): string {
  const palette = CALENDAR_SOURCE_PALETTES[mode];
  return palette.sources[source] ?? palette.unknown;
}
