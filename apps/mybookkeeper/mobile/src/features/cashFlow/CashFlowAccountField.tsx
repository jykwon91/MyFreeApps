import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { OptionSheet, PickerField, SectionError } from "@platform/mobile";
import { useState } from "react";
import { CASH_FLOW_SCREEN_MESSAGES as MESSAGES } from "../../constants/cashFlow";
import { MONEY_VIEWS_MESSAGES } from "../../constants/moneyViews";

const ALL_ACCOUNTS = "all-accounts";

interface CashFlowAccountFieldProps {
  /** The account the figures are narrowed to; null is every account. */
  accountId: string | null;
  accounts: readonly FinancialAccount[];
  error: unknown;
  onChange: (accountId: string | null) => void;
  onRetry: () => void;
}

/** Narrows the figures to one account. Nothing to choose between means no field; a list that failed to load says so and can be retried. */
export default function CashFlowAccountField({ accountId, accounts, error, onChange, onRetry }: CashFlowAccountFieldProps) {
  const [isPicking, setIsPicking] = useState(false);
  if (accounts.length === 0) {
    return error ? <SectionError message={MESSAGES.accountsFailed} onRetry={onRetry} retryLabel={MONEY_VIEWS_MESSAGES.tryAgain} retryingLabel={MONEY_VIEWS_MESSAGES.retrying} /> : null;
  }
  const picked = accounts.find((account) => account.id === accountId);
  return (
    <>
      <PickerField label={MSG.accountLabel} onPress={() => setIsPicking(true)} valueLabel={picked ? financialAccountLabel(picked) : MSG.allAccounts} />
      <OptionSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        onSelect={(next) => {
          setIsPicking(false);
          onChange(next === ALL_ACCOUNTS ? null : next);
        }}
        options={[{ value: ALL_ACCOUNTS, label: MSG.allAccounts }, ...accounts.map((account) => ({ value: account.id, label: financialAccountLabel(account) }))]}
        title={MESSAGES.accountSheetTitle}
        value={accountId ?? ALL_ACCOUNTS}
      />
    </>
  );
}
