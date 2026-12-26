import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { FinancialAccountFormValues } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-values";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { balanceTextToCents, financialAccountFormProblems, financialAccountToFormValues } from "@mybookkeeper/api-client/utils/financialAccountForm";
import { sameFormValues } from "@platform/core/utils/sameFormValues";
import { deviceDecimalSeparator, FormSheet, FormSheetCancelButton, LoadingButton, useFieldChain, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import { isoFromDate } from "../../lib/localDate";
import FinancialAccountBalanceFields from "./FinancialAccountBalanceFields";
import { useFinancialAccountWrites } from "./useFinancialAccountWrites";

/** The quick path for the most common change: today's balance, dated today unless changed. */
export default function UpdateBalanceSheet({ account, onClose }: { account: FinancialAccount; onClose: () => void }) {
  const { colors, fontSize } = useTheme();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [opened] = useState<FinancialAccountFormValues>(() => ({
    ...financialAccountToFormValues(account, decimalSeparator),
    balanceAsOf: isoFromDate(new Date()),
  }));
  const [values, setValues] = useState(opened);
  const [hasTried, setHasTried] = useState(false);
  const writes = useFinancialAccountWrites();
  const problems = financialAccountFormProblems(values, decimalSeparator);
  const fields = useFieldChain(["balanceDollars"], { onLast: save, isLastBlocked: writes.isBusy, lastReturnKey: "done" });

  async function save(): Promise<void> {
    setHasTried(true);
    if (problems.balanceDollars || problems.balanceAsOf) return;
    const cents = balanceTextToCents(values.balanceDollars, decimalSeparator) ?? null;
    const landed = await writes.change(account, { current_balance_cents: cents, balance_as_of: cents === null ? null : values.balanceAsOf }, MESSAGES.balanceSaved);
    if (landed) onClose();
  }

  return (
    <FormSheet failure={writes.failure} hasUnsavedChanges={!sameFormValues(values, opened)} isBusy={writes.isBusy} isOpen onRequestClose={onClose} title={MESSAGES.balanceTitle}>
      <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{financialAccountLabel(account)}</Text>
      <FinancialAccountBalanceFields
        balanceChain={fields.field("balanceDollars")}
        decimalSeparator={decimalSeparator}
        isBusy={writes.isBusy}
        onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
        problems={hasTried ? problems : {}}
        values={values}
      />
      <LoadingButton isLoading={writes.isBusy} loadingText={MESSAGES.saving} onPress={() => void save()}>
        {MESSAGES.saveBalance}
      </LoadingButton>
      <FormSheetCancelButton>{MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
