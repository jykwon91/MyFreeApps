import { BAGS_STALE_HOURS } from "../../data/advisor/advisorConfig";

const MS_PER_HOUR = 3_600_000;

/** True when a bags file written at `savedAt` (ms) is old enough to doubt. */
export function bagsStale(savedAt: number, now: number): boolean {
  return now - savedAt > BAGS_STALE_HOURS * MS_PER_HOUR;
}
