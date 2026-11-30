import type { TransactionPropertySplitRequest } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplitRequest";

export interface PropertySplitActions {
  /** Saves the split and says how it went; true once saved. */
  save: (request: TransactionPropertySplitRequest) => Promise<boolean>;
  /** Asks first, then removes the split. */
  askToRemove: () => void;
  isSaving: boolean;
  isRemoving: boolean;
}
