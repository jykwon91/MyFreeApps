import { formatMinutes } from "./formatMinutes";

/** "1 hr 30 min" — total time as a cook reads it, or null when there is none to show. */
export function formatTotalMinutes(minutes: number | null): string | null {
  if (minutes === null || minutes <= 0) return null;
  return formatMinutes(minutes);
}
