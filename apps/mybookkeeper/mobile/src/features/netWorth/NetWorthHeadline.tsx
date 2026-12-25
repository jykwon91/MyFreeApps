import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import type { NetWorth } from "@mybookkeeper/api-client/types/net-worth/net-worth";
import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { NET_WORTH_CARD_BORDER_WIDTH } from "../../constants/netWorth";
import NetWorthMoney from "./NetWorthMoney";
import { spokenBalance, spokenDay } from "./netWorthSpeech";

interface NetWorthHeadlineProps {
  netWorth: NetWorth;
}

/** The total first and largest, then the two sides it is the difference of. Amounts shrink until they fit; below the floor they wrap at a digit group, so none is split mid-group or hidden. */
export default function NetWorthHeadline({ netWorth }: NetWorthHeadlineProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const money = (cents: number) => formatAccountBalance(cents, netWorth.currency);
  const spoken = [
    `${MSG.net}, ${spokenBalance(netWorth.net_cents, netWorth.currency)}`,
    `${MSG.assets}, ${spokenBalance(netWorth.assets_cents, netWorth.currency)}`,
    `${MSG.liabilities}, ${spokenBalance(netWorth.liabilities_cents, netWorth.currency)}`,
    MSG.asOf(spokenDay(netWorth.as_of)),
  ].join(". ");

  return (
    <View
      accessibilityLabel={spoken}
      accessible
      style={{ gap: spacing.sm, borderWidth: NET_WORTH_CARD_BORDER_WIDTH, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg }}
      testID="net-worth-headline"
    >
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.net}</Text>
      <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }} testID="net-worth-total">{money(netWorth.net_cents)}</NetWorthMoney>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.assets}</Text>
        <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID="net-worth-assets">{money(netWorth.assets_cents)}</NetWorthMoney>
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.liabilities}</Text>
        <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID="net-worth-liabilities">{money(netWorth.liabilities_cents)}</NetWorthMoney>
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MSG.asOf(formatAccountDate(netWorth.as_of))}</Text>
    </View>
  );
}
