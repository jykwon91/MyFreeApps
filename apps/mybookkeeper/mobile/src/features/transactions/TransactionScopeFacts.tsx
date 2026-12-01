import { TRANSACTION_SCOPE_FIELD_LABELS, TRANSACTION_SCOPE_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import { useListSpendingCategoriesQuery } from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { showsSpendingCategory } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import TransactionFact from "./TransactionFact";
import { spendingCategoryLabel } from "./transactionScope";

/** The scope, and the personal category while the scope is personal, as the website's edit form shows them. */
export default function TransactionScopeFacts({ transaction }: { transaction: Transaction }) {
  const isPersonal = showsSpendingCategory(transaction.transaction_scope);
  const { data } = useListSpendingCategoriesQuery(undefined, { skip: !isPersonal });
  return (
    <>
      <TransactionFact label={TRANSACTION_SCOPE_FIELD_LABELS.scope} value={TRANSACTION_SCOPE_LABELS[transaction.transaction_scope]} />
      {isPersonal ? (
        <TransactionFact
          label={TRANSACTION_SCOPE_FIELD_LABELS.spendingCategory}
          value={spendingCategoryLabel(transaction.spending_category_id, data?.items)}
        />
      ) : null}
    </>
  );
}
