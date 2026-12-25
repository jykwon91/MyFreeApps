import { NET_WORTH_MIN_CHART_POINTS, NET_WORTH_RANGES } from "@mybookkeeper/api-client/constants/netWorth";
import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import type { NetWorthHistory } from "@mybookkeeper/api-client/types/net-worth/net-worth-history";
import type { NetWorthRange } from "@mybookkeeper/api-client/types/net-worth/net-worth-range";
import { netWorthChartRows } from "@mybookkeeper/api-client/utils/netWorthChartRows";
import { LoadingRegion, SectionError, SegmentedControl, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { NET_WORTH_CHART_HEIGHT, NET_WORTH_SCREEN_MESSAGES as MESSAGES } from "../../constants/netWorth";
import HomeCard from "../home/HomeCard";
import NetWorthChart from "./NetWorthChart";
import NetWorthValues from "./NetWorthValues";
import { spokenBalance, spokenDay } from "./netWorthSpeech";

interface NetWorthHistoryCardProps {
  range: NetWorthRange;
  onRangeChange: (range: NetWorthRange) => void;
  /** Only ever the answer for `range`: never another range's line under this range's name. */
  history: NetWorthHistory | undefined;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

/** The range picker over the line, with its values in words below. Fixed height while it loads or fails, so what is under it doesn't move. */
export default function NetWorthHistoryCard({ range, onRangeChange, history, isLoading, isError, isRetrying, onRetry }: NetWorthHistoryCardProps) {
  const { colors, fontSize } = useTheme();
  const points = history?.points ?? [];
  const rows = netWorthChartRows(points);
  const first = points[0];
  const last = points[points.length - 1];

  function body() {
    if (isLoading) {
      return (
        <LoadingRegion label={MSG.loading} testID="net-worth-chart-skeleton">
          <Skeleton height={NET_WORTH_CHART_HEIGHT} />
        </LoadingRegion>
      );
    }
    if (!history) {
      return isError ? (
        <View style={{ minHeight: NET_WORTH_CHART_HEIGHT }}>
          <SectionError isRetrying={isRetrying} message={MSG.historyLoadFailed} onRetry={onRetry} retryLabel={MESSAGES.tryAgain} retryingLabel={MESSAGES.retrying} />
        </View>
      ) : null;
    }
    if (points.length < NET_WORTH_MIN_CHART_POINTS) {
      return (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }} testID="net-worth-history-empty">{MSG.historyEmpty}</Text>
      );
    }
    const label = [
      MSG.chartLabel,
      MESSAGES.rangeSummary(
        MESSAGES.rangeSpoken[history.range],
        `${spokenDay(first.day)}, ${spokenBalance(first.net_cents, history.currency)}`,
        `${spokenDay(last.day)}, ${spokenBalance(last.net_cents, history.currency)}`,
      ),
    ].join(". ");
    return (
      <>
        <NetWorthChart accessibilityLabel={label} rows={rows} />
        <NetWorthValues history={history} key={history.range} />
      </>
    );
  }

  return (
    <HomeCard testID="net-worth-history" title={MSG.historyTitle}>
      <SegmentedControl
        accessibilityLabel={MSG.rangeLabel}
        onChange={onRangeChange}
        segments={NET_WORTH_RANGES.map((option) => ({ value: option.key, label: option.label, accessibilityLabel: MESSAGES.rangeSpoken[option.key] }))}
        value={range}
      />
      {body()}
    </HomeCard>
  );
}
