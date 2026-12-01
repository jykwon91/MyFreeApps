import { TRANSACTION_SCOPE_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import { showsSpendingCategory } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { PickerField } from "@platform/mobile";
import { TRANSACTION_EDIT_SHEET } from "../../constants/transactionEdit";
import { TRANSACTION_SHEET_TITLES } from "../../constants/transactionFieldLabels";
import type { TransactionScopeFieldsProps } from "../../types/TransactionScopeFieldsProps";

/** The scope picker, and the personal category picker under it while the scope is personal. */
export default function TransactionScopeFields({ scope, spendingCategoryLabel, onOpenSheet }: TransactionScopeFieldsProps) {
  return (
    <>
      <PickerField label={TRANSACTION_SHEET_TITLES.scope} onPress={() => onOpenSheet(TRANSACTION_EDIT_SHEET.scope)} valueLabel={TRANSACTION_SCOPE_LABELS[scope]} />
      {showsSpendingCategory(scope) ? (
        <PickerField
          label={TRANSACTION_SHEET_TITLES.spendingCategory}
          onPress={() => onOpenSheet(TRANSACTION_EDIT_SHEET.spendingCategory)}
          valueLabel={spendingCategoryLabel}
        />
      ) : null}
    </>
  );
}
