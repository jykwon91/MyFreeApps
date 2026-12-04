import { UPTIME_HISTORY_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import type { HistoryRange } from "@mygamingassistant/api-client/wow/types/serverStatus/historyRange";
import type { ServerStatusHistoryResponse } from "@mygamingassistant/api-client/wow/types/serverStatus/serverStatusHistoryResponse";
import { SectionError, StaleDataBanner, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";
import OutageList from "./OutageList";
import RulesetHistoryRow from "./RulesetHistoryRow";
import TimelineLegend from "./TimelineLegend";
import UptimeHistorySkeleton from "./UptimeHistorySkeleton";

interface UptimeHistoryBodyProps {
  /** The chosen region's last answer. */
  data: ServerStatusHistoryResponse | undefined;
  isError: boolean;
  onRetry: () => unknown;
  range: HistoryRange;
  now: number;
}

/** The history's loading, error, empty and loaded states. */
export default function UptimeHistoryBody({ data, isError, onRetry, range, now }: UptimeHistoryBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (!data) {
    if (!isError) return <UptimeHistorySkeleton />;
    return (
      <SectionError
        message={UPTIME_HISTORY_COPY.failed}
        onRetry={async () => {
          await onRetry();
        }}
        retryingLabel={SERVER_STATUS_MESSAGES.retrying}
        retryLabel={SERVER_STATUS_MESSAGES.retry}
      />
    );
  }
  const maxGapMs = data.max_gap_seconds * 1000;
  return (
    <View style={{ gap: spacing.lg }}>
      <StaleDataBanner isShown={isError} variant="note" />
      {data.rulesets.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{UPTIME_HISTORY_COPY.empty}</Text>
      ) : (
        <>
          {data.rulesets.map((ruleset) => (
            <RulesetHistoryRow key={ruleset.slug} maxGapMs={maxGapMs} now={now} range={range} ruleset={ruleset} />
          ))}
          <TimelineLegend />
          {/* Keyed by region, so "Show all" doesn't carry over to another region's list. */}
          <OutageList key={data.region} maxGapMs={maxGapMs} now={now} rulesets={data.rulesets} />
        </>
      )}
    </View>
  );
}
