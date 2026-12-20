import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import {
  financialAccountBalanceNote,
  financialAccountBalanceText,
  financialAccountDetails,
} from "@mybookkeeper/api-client/utils/financialAccountRowText";
import { ClampedText, useLargeText, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface FinancialAccountRowProps {
  account: FinancialAccount;
}

/** One account: its name and balance, then what kind it is and since when the balance is true. */
export default function FinancialAccountRow({ account }: FinancialAccountRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const details = financialAccountDetails(account);
  const name = financialAccountLabel(account);
  const balance = financialAccountBalanceText(account);
  const note = financialAccountBalanceNote(account);
  return (
    <View
      accessible
      accessibilityLabel={[name, balance, note, details].join(", ")}
      style={{
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
      testID="financial-account-row"
    >
      <View testID="financial-account-row-title" style={{ flexDirection: isLargeText ? "column" : "row", justifyContent: "space-between", gap: isLargeText ? spacing.xs : spacing.md }}>
        <ClampedText numberOfLines={2} style={{ flex: isLargeText ? undefined : 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {name}
        </ClampedText>
        <Text style={{ flexShrink: 0, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{balance}</Text>
      </View>
      <ClampedText numberOfLines={2} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {details}
      </ClampedText>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text>
    </View>
  );
}
