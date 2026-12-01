import type { UseFormRegister } from "react-hook-form";
import { FormField } from "@platform/ui";
import { TRANSACTION_SCOPE_CHOICES, TRANSACTION_SCOPE_FIELD_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import type { TransactionFormValues } from "@/shared/types/transaction/transaction-form-values";
import Select from "@/shared/components/ui/Select";

export interface TransactionScopeSelectProps {
  register: UseFormRegister<TransactionFormValues>;
  value: string;
  dirty: boolean;
}

export default function TransactionScopeSelect({ register, value, dirty }: TransactionScopeSelectProps) {
  return (
    <FormField label={TRANSACTION_SCOPE_FIELD_LABELS.scope} dirty={dirty}>
      {(field) => (
        <Select
          {...register("transaction_scope")}
          value={value}
          data-testid="transaction-scope-select"
          {...field}
        >
          {TRANSACTION_SCOPE_CHOICES.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </Select>
      )}
    </FormField>
  );
}
