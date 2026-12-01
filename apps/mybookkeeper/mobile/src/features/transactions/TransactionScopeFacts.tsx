import { TRANSACTION_SCOPE_FIELD_LABELS, TRANSACTION_SCOPE_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import { useListSpendingCategoriesQuery } from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { showsSpendingCategory } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import TransactionFact from "./TransactionFact";
import TransactionFactRetry from "./TransactionFactRetry";
import { spendingCategoryLabel } from "./transactionScope";

/** The scope, and the personal category while the scope is personal, as the website's edit form shows them. */
export default function TransactionScopeFacts({ transaction }: { transaction: Transaction }) {
  const isPersonal = showsSpendingCategory(transaction.transaction_scope);
  const { data, error, refetch } = useListSpendingCategoriesQuery(undefined, { skip: !isPersonal || transaction.spending_category_id === null });
  const categoryLabel = TRANSACTION_SCOPE_FIELD_LABELS.spendingCategory;
  const categoriesFailed = error !== undefined && data === undefined;
  return (
    <>
      <TransactionFact label={TRANSACTION_SCOPE_FIELD_LABELS.scope} value={TRANSACTION_SCOPE_LABELS[transaction.transaction_scope]} />
      {isPersonal && categoriesFailed ? (
        <TransactionFactRetry label={categoryLabel} message={PICKER_LOAD_MESSAGES.spendingCategoriesFailed} onRetry={refetch} retryLabel={PICKER_LOAD_MESSAGES.retry} />
      ) : null}
      {isPersonal && !categoriesFailed ? (
        <TransactionFact label={categoryLabel} value={spendingCategoryLabel(transaction.spending_category_id, data?.items, false)} />
      ) : null}
    </>
  );
}
