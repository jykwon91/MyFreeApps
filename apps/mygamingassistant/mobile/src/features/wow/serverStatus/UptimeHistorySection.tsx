import { HISTORY_RANGE_OPTIONS } from "@mygamingassistant/api-client/wow/data/serverStatus/historyRanges";
import { UPTIME_HISTORY_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { useHistoryRange } from "@mygamingassistant/api-client/wow/hooks/useHistoryRange";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { localTimeZoneName } from "@mygamingassistant/api-client/wow/lib/serverStatus/formatLocalTime";
import type { ServerStatusHistoryResponse } from "@mygamingassistant/api-client/wow/types/serverStatus/serverStatusHistoryResponse";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { HISTORY_TICK_MS } from "../../../constants/serverStatus";
import SectionCard from "../shared/SectionCard";
import UptimeHistoryBody from "./UptimeHistoryBody";

interface UptimeHistorySectionProps {
  data: ServerStatusHistoryResponse | undefined;
  isError: boolean;
  onRetry: () => unknown;
}

const RANGE_SEGMENTS = HISTORY_RANGE_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

/** Uptime timelines per ruleset for the last day or week, plus the week's outages. */
export default function UptimeHistorySection({ data, isError, onRetry }: UptimeHistorySectionProps) {
  const { colors, fontSize } = useTheme();
  const [range, setRange] = useHistoryRange();
  const now = useNow(HISTORY_TICK_MS);
  return (
    <SectionCard title={UPTIME_HISTORY_COPY.heading}>
      <SegmentedControl accessibilityLabel={UPTIME_HISTORY_COPY.rangeLabel} onChange={setRange} segments={RANGE_SEGMENTS} value={range} />
      <UptimeHistoryBody data={data} isError={isError} now={now} onRetry={onRetry} range={range} />
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{UPTIME_HISTORY_COPY.footnote(localTimeZoneName())}</Text>
    </SectionCard>
  );
}
