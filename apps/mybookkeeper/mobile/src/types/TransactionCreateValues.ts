import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";

import type { TransactionAccountValues } from "./TransactionAccountValues";

export interface TransactionCreateValues extends TransactionAccountValues {
  /** "YYYY-MM-DD" */
  date: string;
  type: TransactionType;
  amount: string;
  vendor: string;
  description: string;
  category: string;
  propertyId: string | null;
  /** Empty when there is none. */
  channel: string;
  /** Empty when there is none. */
  paymentMethod: string;
  taxRelevant: boolean;
  scope: TransactionScope;
  /** Only meaningful while the scope is personal. */
  spendingCategoryId: string | null;
}
