import type { NetWorthHistory } from "@mybookkeeper/api-client/types/net-worth/net-worth-history";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { LoadMoreFooter, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { NET_WORTH_LOAD_MORE_MESSAGES, NET_WORTH_SCREEN_MESSAGES as MESSAGES, NET_WORTH_VALUES_PAGE } from "../../constants/netWorth";
import NetWorthMoney from "./NetWorthMoney";
import NetWorthValueRow from "./NetWorthValueRow";
import { netWorthHistorySummary } from "./netWorthHistorySummary";
import { spokenBalance, spokenDay } from "./netWorthSpeech";

interface NetWorthValuesProps {
  history: NetWorthHistory;
}

/** The chart in words: where the range starts and ends and its lowest and highest day, then every day, newest first. */
export default function NetWorthValues({ history }: NetWorthValuesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [shown, setShown] = useState(NET_WORTH_VALUES_PAGE);
  const summary = netWorthHistorySummary(history.points);
  if (!summary) return null;
  const newestFirst = [...history.points].reverse();

  return (
    <View style={{ gap: spacing.sm }} testID="net-worth-values">
      <NetWorthValueRow currency={history.currency} label={MESSAGES.start} point={summary.start} />
      <NetWorthValueRow currency={history.currency} label={MESSAGES.latest} point={summary.latest} />
      <NetWorthValueRow currency={history.currency} label={MESSAGES.lowest} point={summary.lowest} />
      <NetWorthValueRow currency={history.currency} label={MESSAGES.highest} point={summary.highest} />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((was) => !was)}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
        testID="net-worth-values-toggle"
      >
        <Text style={{ color: colors.primary, fontSize: fontSize.sm, fontWeight: "600" }}>{isOpen ? MESSAGES.hideValues : MESSAGES.showValues}</Text>
      </Pressable>
      {isOpen ? (
        <View style={{ gap: spacing.sm }} testID="net-worth-values-list">
          {newestFirst.slice(0, shown).map((point) => (
            <View
              accessibilityLabel={`${spokenDay(point.day)}, ${spokenBalance(point.net_cents, history.currency)}`}
              accessible
              key={point.day}
              style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}
            >
              <Text style={{ flexShrink: 1, color: colors.mutedForeground, fontSize: fontSize.sm }}>{formatAccountDate(point.day)}</Text>
              <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.sm }}>{formatAccountBalance(point.net_cents, history.currency)}</NetWorthMoney>
            </View>
          ))}
          {shown < newestFirst.length ? (
            <LoadMoreFooter
              isError={false}
              isLoading={false}
              messages={NET_WORTH_LOAD_MORE_MESSAGES}
              onLoadMore={() => setShown((count) => count + NET_WORTH_VALUES_PAGE)}
              shown={shown}
              total={newestFirst.length}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
