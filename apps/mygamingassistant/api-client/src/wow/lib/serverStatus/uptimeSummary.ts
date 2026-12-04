import { HISTORY_RANGE_OPTIONS } from "../../data/serverStatus/historyRanges";
import type { HistoryRange } from "../../types/serverStatus/historyRange";
import type { TimelineSegment } from "../../types/serverStatus/timelineSegment";
import type { UptimeSummary } from "../../types/serverStatus/uptimeSummary";
import { formatUptime, uptimePercent } from "./uptime";

/** "99.8% up" / "No data", and "Normal: up 99.8% of the recorded time in the last 24 hours". */
export function uptimeSummary(name: string, segments: readonly TimelineSegment[], range: HistoryRange): UptimeSummary {
  const words = HISTORY_RANGE_OPTIONS.find((option) => option.id === range)?.label.toLowerCase() ?? range;
  const percent = uptimePercent(segments);
  if (percent === null) return { text: "No data", barLabel: `${name}: no data for the ${words}` };
  return {
    text: `${formatUptime(percent)} up`,
    barLabel: `${name}: up ${formatUptime(percent)} of the recorded time in the ${words}`,
  };
}
