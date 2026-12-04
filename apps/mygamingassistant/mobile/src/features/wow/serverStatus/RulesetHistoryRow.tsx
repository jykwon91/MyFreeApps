import { HISTORY_RANGE_MS } from "@mygamingassistant/api-client/wow/data/serverStatus/historyRanges";
import { streakLine } from "@mygamingassistant/api-client/wow/lib/serverStatus/streakLine";
import { rulesetTimeline } from "@mygamingassistant/api-client/wow/lib/serverStatus/timeline";
import { uptimeSummary } from "@mygamingassistant/api-client/wow/lib/serverStatus/uptimeSummary";
import type { HistoryRange } from "@mygamingassistant/api-client/wow/types/serverStatus/historyRange";
import type { RulesetHistory } from "@mygamingassistant/api-client/wow/types/serverStatus/rulesetHistory";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import TimelineBar from "./TimelineBar";

interface RulesetHistoryRowProps {
  ruleset: RulesetHistory;
  range: HistoryRange;
  now: number;
  maxGapMs: number;
}

/** A ruleset's name and uptime, its timeline bar, and how long it's been up or down. */
export default function RulesetHistoryRow({ ruleset, range, now, maxGapMs }: RulesetHistoryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const start = now - HISTORY_RANGE_MS[range];
  const segments = rulesetTimeline(ruleset.points, start, now, maxGapMs);
  const { text, barLabel } = uptimeSummary(ruleset.name, segments, range);
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{ruleset.name}</Text>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{text}</Text>
      </View>
      <TimelineBar end={now} label={barLabel} segments={segments} start={start} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{streakLine(ruleset, now, maxGapMs)}</Text>
    </View>
  );
}
