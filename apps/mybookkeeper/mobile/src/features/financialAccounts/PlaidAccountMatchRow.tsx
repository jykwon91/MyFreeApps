import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { TRANSACTION_SCOPE_LABELS, TRANSACTION_SCOPES } from "@mybookkeeper/api-client/constants/transactionScopes";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { PlaidAccountSelection } from "@mybookkeeper/api-client/types/plaid/plaid-account-selection";
import type { PlaidLinkAccount } from "@mybookkeeper/api-client/types/plaid/plaid-link-account";
import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { ChoiceGroup, ClampedText, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES, NEW_ACCOUNT_CHOICE } from "../../constants/bankConnections";

const SCOPE_CHOICES = TRANSACTION_SCOPES.map((scope) => ({ value: scope, label: TRANSACTION_SCOPE_LABELS[scope] }));

interface PlaidAccountMatchRowProps {
  account: PlaidLinkAccount;
  selection: PlaidAccountSelection;
  /** Accounts this one may be linked to: linkable, and not already chosen for another bank account. */
  options: readonly FinancialAccount[];
  isDisabled: boolean;
  onChange: (selection: PlaidAccountSelection) => void;
}

/** One bank account from Link: add it as new or keep it with one already tracked, and how its transactions are filed. */
export default function PlaidAccountMatchRow({ account, selection, options, isDisabled, onChange }: PlaidAccountMatchRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const accountChoices = [{ value: NEW_ACCOUNT_CHOICE, label: MSG.addAsNew }, ...options.map((option) => ({ value: option.id, label: financialAccountLabel(option) }))];
  return (
    <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }} testID="plaid-match-row">
      <ClampedText accessibilityRole="header" numberOfLines={2} style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>
        {financialAccountLabel(account)}
      </ClampedText>
      <ChoiceGroup<string>
        disabled={isDisabled}
        label={MESSAGES.matchAccountLabel}
        onChange={(value) => onChange({ ...selection, financial_account_id: value === NEW_ACCOUNT_CHOICE ? null : value })}
        options={accountChoices}
        value={selection.financial_account_id ?? NEW_ACCOUNT_CHOICE}
      />
      <ChoiceGroup<TransactionScope>
        disabled={isDisabled}
        label={MESSAGES.matchScopeLabel}
        onChange={(scope) => onChange({ ...selection, default_transaction_scope: scope })}
        options={SCOPE_CHOICES}
        value={selection.default_transaction_scope}
      />
    </View>
  );
}
