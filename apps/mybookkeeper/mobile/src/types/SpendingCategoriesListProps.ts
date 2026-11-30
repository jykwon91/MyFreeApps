import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";

export interface SpendingCategoriesListProps {
  items: readonly SpendingCategory[];
  /** False for a viewer, who sees the list without its buttons. */
  canWrite: boolean;
}
