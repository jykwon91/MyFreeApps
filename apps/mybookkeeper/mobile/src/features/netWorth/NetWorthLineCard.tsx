import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { netWorthLineNote } from "@mybookkeeper/api-client/utils/netWorthLineNote";
import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { NET_WORTH_SCREEN_MESSAGES as MESSAGES } from "../../constants/netWorth";
import NetWorthMoney from "./NetWorthMoney";
import { spokenBalance } from "./netWorthSpeech";

interface NetWorthLineCardProps {
  line: NetWorthLine;
  totalCurrency: string;
  onEditValue: (line: NetWorthLine) => void;
  onUpdateLoan: (line: NetWorthLine) => void;
}

/** One account, loan or property. A property's value is edited here; an out-of-date loan opens its edit screen. */
export default function NetWorthLineCard({ line, totalCurrency, onEditValue, onUpdateLoan }: NetWorthLineCardProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const isFlagged = line.is_stale || line.amount_cents === null;
  const note = netWorthLineNote(line, totalCurrency);
  const amount = line.amount_cents === null ? MESSAGES.noAmount : formatAccountBalance(line.amount_cents, line.currency);
  const spokenAmount = line.amount_cents === null ? MSG.noValue : spokenBalance(line.amount_cents, line.currency);
  const summary = [line.name, spokenAmount, line.detail, note].filter(Boolean).join(", ");

  return (
    <View
      style={{ gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md }}
      testID={`net-worth-line-${line.id}`}
    >
      <View accessibilityLabel={summary} accessible style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.md }}>
          <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{line.name}</Text>
          <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }} testID="net-worth-line-amount">{amount}</NetWorthMoney>
        </View>
        {line.detail ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{line.detail}</Text> : null}
        <Text
          style={{ color: isFlagged ? colors.foreground : colors.mutedForeground, fontSize: fontSize.sm, fontWeight: isFlagged ? "600" : "400" }}
          testID="net-worth-line-note"
        >
          {note}
        </Text>
      </View>
      {line.source === "property" ? (
        <LoadingButton
          accessibilityLabel={line.amount_cents === null ? MESSAGES.addValueLabel(line.name) : MESSAGES.editValueLabel(line.name)}
          onPress={() => onEditValue(line)}
          variant="secondary"
        >
          {line.amount_cents === null ? MSG.addValue : MSG.editValue}
        </LoadingButton>
      ) : null}
      {line.source === "mortgage" && line.is_stale ? (
        <LoadingButton accessibilityLabel={MESSAGES.updateLoanLabel(line.name)} onPress={() => onUpdateLoan(line)} variant="secondary">
          {MSG.update}
        </LoadingButton>
      ) : null}
      {line.source === "account" && line.is_stale ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MESSAGES.accountBalanceOnWebsite}</Text>
      ) : null}
    </View>
  );
}
