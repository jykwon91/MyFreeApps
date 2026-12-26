import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { OptionSheet, PickerField } from "@platform/mobile";
import { useState } from "react";
import { ALL_INVESTMENT_ACCOUNTS } from "../../constants/investments";

interface InvestmentsAccountFieldProps {
  /** The account the holdings on screen are narrowed to; null is every account. It is the one the query was asked for, so the label always names what is shown. */
  accountId: string | null;
  accounts: readonly FinancialAccount[];
  onChange: (accountId: string | null) => void;
}

/** Narrows the holdings to one investment account, or shows them all together. */
export default function InvestmentsAccountField({ accountId, accounts, onChange }: InvestmentsAccountFieldProps) {
  const [isPicking, setIsPicking] = useState(false);
  const picked = accounts.find((account) => account.id === accountId);
  return (
    <>
      <PickerField label={MSG.accountLabel} onPress={() => setIsPicking(true)} valueLabel={picked ? financialAccountLabel(picked) : MSG.allAccounts} />
      <OptionSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        onSelect={(next) => {
          setIsPicking(false);
          onChange(next === ALL_INVESTMENT_ACCOUNTS ? null : next);
        }}
        options={[{ value: ALL_INVESTMENT_ACCOUNTS, label: MSG.allAccounts }, ...accounts.map((account) => ({ value: account.id, label: financialAccountLabel(account) }))]}
        title={MSG.accountLabel}
        value={accountId ?? ALL_INVESTMENT_ACCOUNTS}
      />
    </>
  );
}
