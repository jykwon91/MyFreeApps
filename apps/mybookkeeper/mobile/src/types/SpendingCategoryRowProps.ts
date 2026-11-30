import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";

export interface SpendingCategoryRowProps {
  category: SpendingCategory;
  /** False for a viewer, who sees the list without its buttons. */
  canWrite: boolean;
  /** Whether this row is showing its rename field. Only one row does at a time. */
  isEditing: boolean;
  onStartEditing: () => void;
  onStopEditing: () => void;
}
