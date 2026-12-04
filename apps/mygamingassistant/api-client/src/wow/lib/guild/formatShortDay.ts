import { formatUtcDay } from "../formatUtcDay";

/** A stored UTC day ("2026-11-12") as "Nov 12". */
export function formatShortDay(day: string): string {
  return formatUtcDay(day, { month: "short", day: "numeric" });
}
