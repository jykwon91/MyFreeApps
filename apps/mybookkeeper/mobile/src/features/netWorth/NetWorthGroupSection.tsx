import { NET_WORTH_GROUP_LABELS } from "@mybookkeeper/api-client/constants/netWorthMessages";
import type { NetWorthGroup } from "@mybookkeeper/api-client/types/net-worth/net-worth-group";
import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import NetWorthLineCard from "./NetWorthLineCard";
import NetWorthMoney from "./NetWorthMoney";
import { spokenBalance } from "./netWorthSpeech";

interface NetWorthGroupSectionProps {
  group: NetWorthGroup;
  currency: string;
  onEditValue: (line: NetWorthLine) => void;
  onUpdateLoan: (line: NetWorthLine) => void;
}

/** One group (Cash, Property, Loans & mortgages...) with the total the server gives for it, then its lines. */
export default function NetWorthGroupSection({ group, currency, onEditValue, onUpdateLoan }: NetWorthGroupSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = NET_WORTH_GROUP_LABELS[group.key];
  return (
    <View style={{ gap: spacing.sm }} testID={`net-worth-group-${group.key}`}>
      <View
        accessibilityLabel={`${label}, ${spokenBalance(group.total_cents, currency)}`}
        accessibilityRole="header"
        accessible
        style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.md }}
      >
        <Text style={{ flexShrink: 1, color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "600" }}>{label}</Text>
        <NetWorthMoney style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }} testID="net-worth-group-total">
          {formatAccountBalance(group.total_cents, currency)}
        </NetWorthMoney>
      </View>
      {group.lines.map((line) => (
        <NetWorthLineCard key={`${line.source}-${line.id}`} line={line} onEditValue={onEditValue} onUpdateLoan={onUpdateLoan} totalCurrency={currency} />
      ))}
    </View>
  );
}
