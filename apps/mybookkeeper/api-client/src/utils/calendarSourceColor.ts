import { CALENDAR_SOURCE_COLORS, CALENDAR_UNKNOWN_SOURCE_COLOR } from "../constants/calendarSourceColors";

/** The color a source is drawn in, on the website's calendar and the phone's. */
export function getSourceColor(source: string): string {
  return CALENDAR_SOURCE_COLORS[source] ?? CALENDAR_UNKNOWN_SOURCE_COLOR;
}
