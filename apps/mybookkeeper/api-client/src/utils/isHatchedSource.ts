import { CALENDAR_HATCHED_SOURCES } from "../constants/calendarHatch";

export function isHatchedSource(source: string): boolean {
  return CALENDAR_HATCHED_SOURCES.includes(source);
}
