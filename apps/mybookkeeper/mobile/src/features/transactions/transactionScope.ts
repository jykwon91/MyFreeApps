import { DEFAULT_TRANSACTION_SCOPE, TRANSACTION_SCOPES } from "@mybookkeeper/api-client/constants/transactionScopes";
import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import { NONE_CHOICE } from "../../constants/transactionCreateOptions";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { SPENDING_CATEGORY_PICKER } from "../../constants/transactionFieldLabels";
import type { TransactionChoice } from "../../types/TransactionChoice";

/** A pick from the scope sheet. Its options are the scopes, so anything else can't arrive. */
export function scopeFromChoice(value: string): TransactionScope {
  return TRANSACTION_SCOPES.find((scope) => scope === value) ?? DEFAULT_TRANSACTION_SCOPE;
}

/** "None", then the live categories. */
export function spendingCategoryChoices(categories: readonly SpendingCategory[]): TransactionChoice[] {
  return [NONE_CHOICE, ...categories.map((category) => ({ value: category.id, label: category.name }))];
}

/** A category the list no longer offers has been archived since it was picked. */
export function spendingCategoryLabel(id: string | null, categories: readonly SpendingCategory[] | undefined, loadFailed: boolean): string {
  if (id === null) return NONE_CHOICE.label;
  if (!categories) return loadFailed ? PICKER_LOAD_MESSAGES.spendingCategoriesFailed : SPENDING_CATEGORY_PICKER.loading;
  return categories.find((category) => category.id === id)?.name ?? SPENDING_CATEGORY_PICKER.archived;
}
