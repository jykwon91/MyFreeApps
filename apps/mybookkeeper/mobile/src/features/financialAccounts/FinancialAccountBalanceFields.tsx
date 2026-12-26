import { financialAccountProblemMessages } from "@mybookkeeper/api-client/constants/financialAccountFormText";
import type { FinancialAccountFormProblems } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-problems";
import type { FinancialAccountFormValues } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-values";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { FIELD_PRESETS, FormField, type FieldChainProps, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { FINANCIAL_ACCOUNT_BALANCE_KEYBOARD, FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import OptionalDateField from "../shell/OptionalDateField";

type BalanceField = "balanceDollars" | "balanceAsOf";

interface FinancialAccountBalanceFieldsProps {
  values: Pick<FinancialAccountFormValues, BalanceField>;
  onChange: (field: BalanceField, value: string) => void;
  /** Only shown once the person has tried to save, so a half-typed form isn't scolded. */
  problems: FinancialAccountFormProblems;
  decimalSeparator: DecimalSeparator;
  isBusy: boolean;
  /** What the keyboard's Return key does on the balance field, from the form's field chain. */
  balanceChain: FieldChainProps;
}

/** The balance and the date it was true on. Shared by the account form and the Update balance sheet. */
export default function FinancialAccountBalanceFields({ values, onChange, problems, decimalSeparator, isBusy, balanceChain }: FinancialAccountBalanceFieldsProps) {
  const { spacing } = useTheme();
  const messages = financialAccountProblemMessages(decimalSeparator);
  const balanceProblem = problems.balanceDollars ? messages[problems.balanceDollars] : undefined;
  const dateProblem = problems.balanceAsOf ? messages[problems.balanceAsOf] : undefined;
  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.decimal}
        {...balanceChain}
        editable={!isBusy}
        error={balanceProblem}
        hint={MESSAGES.balanceHint}
        keyboardType={FINANCIAL_ACCOUNT_BALANCE_KEYBOARD}
        label={MESSAGES.balance}
        onChangeText={(text) => onChange("balanceDollars", text)}
        placeholder={`0${decimalSeparator}00`}
        value={values.balanceDollars}
      />
      <OptionalDateField
        disabled={isBusy}
        error={dateProblem}
        label={MESSAGES.balanceAsOf}
        onChange={(iso) => onChange("balanceAsOf", iso ?? "")}
        startsAt={new Date()}
        value={values.balanceAsOf || null}
      />
    </View>
  );
}
