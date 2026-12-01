import { TRANSACTION_SCOPE_CHOICES } from "@mybookkeeper/api-client/constants/transactionScopes";
import { useListSpendingCategoriesQuery } from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import { showsSpendingCategory } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { NONE_OPTION_VALUE } from "../../constants/transactionEdit";
import { pickerLoadError } from "../../lib/pickerLoadError";
import type { TransactionScopeChange } from "../../types/TransactionScopeChange";
import type { TransactionScopeSheets } from "../../types/TransactionScopeSheets";
import { fromChoice } from "./transactionCreateValues";
import { scopeFromChoice, spendingCategoryChoices, spendingCategoryLabel } from "./transactionScope";

/** The scope and personal-category sheets. The categories are read only while the scope is personal, as the website's picker does. */
export function useTransactionScopeSheets(
  scope: TransactionScope,
  spendingCategoryId: string | null,
  update: (change: TransactionScopeChange) => void,
): TransactionScopeSheets {
  const { data, error, refetch } = useListSpendingCategoriesQuery(undefined, { skip: !showsSpendingCategory(scope) });
  const categories = data?.items;
  return {
    scope: {
      options: [...TRANSACTION_SCOPE_CHOICES],
      value: scope,
      apply: (value) => update({ scope: scopeFromChoice(value) }),
    },
    spendingCategory: {
      options: categories ? spendingCategoryChoices(categories) : [],
      emptyText: PICKER_LOAD_MESSAGES.spendingCategoriesLoading,
      loadError: pickerLoadError({ hasLoaded: categories !== undefined, error, refetch }, PICKER_LOAD_MESSAGES.spendingCategoriesFailed),
      value: spendingCategoryId ?? NONE_OPTION_VALUE,
      apply: (value) => update({ spendingCategoryId: fromChoice(value) || null }),
    },
    spendingCategoryLabel: spendingCategoryLabel(spendingCategoryId, categories, error !== undefined),
  };
}
