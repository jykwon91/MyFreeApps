import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";

export interface SpendingCategoryRowViewProps {
  category: SpendingCategory;
  /** False for a viewer, who sees the name without its buttons. */
  canWrite: boolean;
  isArchiving: boolean;
  onRename: () => void;
  onArchive: () => void;
}
