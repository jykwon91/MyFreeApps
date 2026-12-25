import type { NetWorthHistoryPoint } from "@mybookkeeper/api-client/types/net-worth/net-worth-history-point";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FitMoney from "../money/FitMoney";
import { spokenBalance, spokenDay } from "../money/moneySpeech";

interface NetWorthValueRowProps {
  label: string;
  point: NetWorthHistoryPoint;
  currency: string;
}

/** One picked day of the history: what it is called, its date and the net worth that day. */
export default function NetWorthValueRow({ label, point, currency }: NetWorthValueRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={`${label}, ${spokenDay(point.day)}, ${spokenBalance(point.net_cents, currency)}`}
      accessible
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}
    >
      <Text style={{ flexShrink: 1, color: colors.mutedForeground, fontSize: fontSize.sm }}>{`${label} · ${formatAccountDate(point.day)}`}</Text>
      <FitMoney style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>{formatAccountBalance(point.net_cents, currency)}</FitMoney>
    </View>
  );
}
