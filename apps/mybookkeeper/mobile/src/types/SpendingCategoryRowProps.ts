import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";

export interface SpendingCategoryRowProps {
  category: SpendingCategory;
  /** False for a viewer, who sees the list without its buttons. */
  canWrite: boolean;
}
