import { FINANCIAL_ACCOUNT_LIST_TEXT as TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import type { FinancialAccountTotals } from "@mybookkeeper/api-client/types/financial-account/financial-account-totals";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { financialAccountTotalLabel } from "@mybookkeeper/api-client/utils/financialAccountTotalLabel";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface FinancialAccountsTotalsProps {
  totals: readonly FinancialAccountTotals[];
}

/** What you have, what you owe and the difference, per currency. Totals are never converted across currencies. */
export default function FinancialAccountsTotals({ totals }: FinancialAccountsTotalsProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  if (totals.length === 0) {
    return (
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg }} testID="financial-accounts-no-totals">
        {TEXT.noTotalsYet}
      </Text>
    );
  }
  const showCurrency = totals.length > 1;
  const lines = (total: FinancialAccountTotals) => [
    { label: TEXT.totalNet, cents: total.net_cents, isHeadline: true },
    { label: TEXT.totalAssets, cents: total.assets_cents, isHeadline: false },
    { label: TEXT.totalLiabilities, cents: total.liabilities_cents, isHeadline: false },
  ];
  return (
    <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg }} testID="financial-accounts-totals">
      {totals.map((total) => (
        <View
          key={total.currency}
          style={{ gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md }}
        >
          {lines(total).map((line) => (
            <View accessible key={line.label} style={{ gap: spacing.xs }}>
              <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>
                {financialAccountTotalLabel(line.label, total.currency, showCurrency)}
              </Text>
              <Text
                style={{ color: colors.foreground, fontSize: line.isHeadline ? fontSize.xl : fontSize.md, fontWeight: line.isHeadline ? "700" : "600" }}
              >
                {formatAccountBalance(line.cents, total.currency)}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{TEXT.totalsNote}</Text>
    </View>
  );
}
