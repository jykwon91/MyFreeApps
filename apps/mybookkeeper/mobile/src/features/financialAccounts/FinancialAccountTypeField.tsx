import { FINANCIAL_ACCOUNT_TYPE_LABELS } from "@mybookkeeper/api-client/constants/financialAccountTypes";
import { isFinancialAccountType } from "@mybookkeeper/api-client/utils/financialAccountForm";
import { FieldError, OptionSheet, PickerField } from "@platform/mobile";
import { useState } from "react";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES, FINANCIAL_ACCOUNT_TYPE_OPTIONS } from "../../constants/financialAccountForm";

interface FinancialAccountTypeFieldProps {
  /** A kind of account, or "" until one is chosen. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled: boolean;
}

/** What kind of account this is, which decides whether it counts as what you have or what you owe. */
export default function FinancialAccountTypeField({ value, onChange, error, disabled }: FinancialAccountTypeFieldProps) {
  const [isPicking, setIsPicking] = useState(false);
  return (
    <>
      <PickerField
        disabled={disabled}
        error={error}
        label={MESSAGES.type}
        onPress={() => setIsPicking(true)}
        required
        valueLabel={isFinancialAccountType(value) ? FINANCIAL_ACCOUNT_TYPE_LABELS[value] : MESSAGES.typeNone}
      />
      <FieldError message={error} name={MESSAGES.type} />
      <OptionSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        onSelect={(next) => {
          setIsPicking(false);
          onChange(next);
        }}
        options={FINANCIAL_ACCOUNT_TYPE_OPTIONS}
        title={MESSAGES.typeSheetTitle}
        value={value === "" ? null : value}
      />
    </>
  );
}
