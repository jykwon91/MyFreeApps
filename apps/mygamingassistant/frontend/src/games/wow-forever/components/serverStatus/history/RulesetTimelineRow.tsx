import TimelineBar from "@/games/wow-forever/components/serverStatus/history/TimelineBar";
import { HISTORY_RANGE_MS } from "@mygamingassistant/api-client/wow/data/serverStatus/historyRanges";
import { streakLine } from "@mygamingassistant/api-client/wow/lib/serverStatus/streakLine";
import { rulesetTimeline } from "@mygamingassistant/api-client/wow/lib/serverStatus/timeline";
import { uptimeSummary } from "@mygamingassistant/api-client/wow/lib/serverStatus/uptimeSummary";
import type { HistoryRange } from "@mygamingassistant/api-client/wow/types/serverStatus/historyRange";
import type { RulesetHistory } from "@mygamingassistant/api-client/wow/types/serverStatus/rulesetHistory";

interface RulesetTimelineRowProps {
  ruleset: RulesetHistory;
  range: HistoryRange;
  now: number;
  maxGapMs: number;
}

/** A ruleset's name, how long it's been up or down, its uptime and its timeline bar. */
export default function RulesetTimelineRow({ ruleset, range, now, maxGapMs }: RulesetTimelineRowProps) {
  const start = now - HISTORY_RANGE_MS[range];
  const segments = rulesetTimeline(ruleset.points, start, now, maxGapMs);
  const { text, barLabel } = uptimeSummary(ruleset.name, segments, range);
  return (
    <li className="space-y-1.5" data-testid="ruleset-history" data-slug={ruleset.slug}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <span className="font-medium">{ruleset.name}</span>
        <span className="text-muted-foreground">{text}</span>
      </div>
      <TimelineBar segments={segments} start={start} end={now} label={barLabel} />
      <p className="text-xs text-muted-foreground">{streakLine(ruleset, now, maxGapMs)}</p>
    </li>
  );
}
