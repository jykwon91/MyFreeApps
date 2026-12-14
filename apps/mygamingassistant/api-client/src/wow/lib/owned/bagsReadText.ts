import { BAGS_STALE_HOURS } from "../../data/advisor/advisorConfig";
import { relativeTime } from "../serverStatusTime";

const MS_PER_HOUR = 3_600_000;

/** "Bags and bank last read 3 days ago" and whether that is old enough to doubt. Pure. */
export function bagsReadText(savedAt: number, now: number): { text: string; stale: boolean } {
  return {
    text: `Bags and bank last read ${relativeTime(new Date(savedAt).toISOString(), now)}`,
    stale: now - savedAt > BAGS_STALE_HOURS * MS_PER_HOUR,
  };
}
