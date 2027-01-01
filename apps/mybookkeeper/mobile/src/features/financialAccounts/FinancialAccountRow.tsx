import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import {
  financialAccountBalanceNote,
  financialAccountBalanceText,
  financialAccountDetails,
} from "@mybookkeeper/api-client/utils/financialAccountRowText";
import { TRANSACTION_ACCOUNT_MESSAGES as ACCOUNT_MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import { ClampedText, LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import { NO_FILTERS } from "../../constants/transactionFilters";
import type { FinancialAccountRowActions } from "../../types/FinancialAccountRowActions";
import { transactionsLink } from "../transactions/transactionFilters";

interface FinancialAccountRowProps {
  account: FinancialAccount;
  /** Update balance and Edit; none for someone who may only look. */
  actions: FinancialAccountRowActions | null;
}

/** One account: its name and balance, then what kind it is and since when the balance is true. */
export default function FinancialAccountRow({ account, actions }: FinancialAccountRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const details = financialAccountDetails(account);
  const name = financialAccountLabel(account);
  const balance = financialAccountBalanceText(account);
  const note = financialAccountBalanceNote(account);
  const isOpen = account.closed_on === null;
  return (
    <View
      style={{
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
      testID="financial-account-row"
    >
      <View accessible accessibilityLabel={[name, balance, note, details].join(", ")} style={{ gap: spacing.xs }}>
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
      <LoadingButton
        accessibilityLabel={`${ACCOUNT_MESSAGES.viewTransactions}, ${name}`}
        onPress={() => router.navigate(transactionsLink({ ...NO_FILTERS, accountId: account.id }))}
        variant="ghost"
      >
        {ACCOUNT_MESSAGES.viewTransactions}
      </LoadingButton>
      {actions ? (
        <View style={{ flexDirection: isLargeText ? "column" : "row", gap: spacing.sm }}>
          {isOpen ? (
            <LoadingButton accessibilityLabel={MESSAGES.updateBalanceLabel(name)} onPress={() => actions.onUpdateBalance(account)} style={{ flex: isLargeText ? undefined : 1 }} variant="secondary">
              {MESSAGES.updateBalance}
            </LoadingButton>
          ) : null}
          <LoadingButton accessibilityLabel={MESSAGES.editLabel(name)} onPress={() => actions.onEdit(account)} style={{ flex: isLargeText ? undefined : 1 }} variant="secondary">
            {MESSAGES.edit}
          </LoadingButton>
        </View>
      ) : null}
    </View>
  );
}
