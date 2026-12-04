import {
  SERVER_STATUS_HISTORY_POLLING,
  useGetServerStatusHistoryQuery,
} from "@mygamingassistant/api-client/wow/api/wowServerStatusApi";
import ServerStatusHistoryBody from "@/games/wow-forever/components/serverStatus/history/ServerStatusHistoryBody";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { HISTORY_RANGE_OPTIONS } from "@mygamingassistant/api-client/wow/data/serverStatus/historyRanges";
import { UPTIME_HISTORY_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { useHistoryRange } from "@mygamingassistant/api-client/wow/hooks/useHistoryRange";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { useWowRegion } from "@mygamingassistant/api-client/wow/hooks/useWowRegion";
import { localTimeZoneName } from "@mygamingassistant/api-client/wow/lib/serverStatus/formatLocalTime";

const CLOCK_TICK_MS = 60_000;

/** Uptime timelines per ruleset for the last day or week, plus the week's outages. Follows the saved region. */
export default function ServerStatusHistorySection() {
  const [region] = useWowRegion();
  const [range, setRange] = useHistoryRange();
  const now = useNow(CLOCK_TICK_MS);
  const { data, isLoading, isError, isFetching, refetch } = useGetServerStatusHistoryQuery(region, SERVER_STATUS_HISTORY_POLLING);
  return (
    <section aria-label={UPTIME_HISTORY_COPY.heading} className="rounded-xl border bg-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">{UPTIME_HISTORY_COPY.heading}</h2>
        <SegmentedToggle label={UPTIME_HISTORY_COPY.rangeLabel} options={HISTORY_RANGE_OPTIONS} value={range} onChange={setRange} />
      </div>
      <ServerStatusHistoryBody
        data={data}
        isLoading={isLoading}
        isError={isError}
        isFetching={isFetching}
        onRetry={() => void refetch()}
        range={range}
        now={now}
      />
      <p className="text-xs text-muted-foreground">
        {UPTIME_HISTORY_COPY.footnote(localTimeZoneName())}
      </p>
    </section>
  );
}
