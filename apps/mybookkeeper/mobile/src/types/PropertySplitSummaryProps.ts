import type { TransactionPropertySplit } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplit";

export interface PropertySplitSummaryProps {
  splits: readonly TransactionPropertySplit[];
  propertyNames: ReadonlyMap<string, string>;
  /** False when there aren't enough properties to change the split to. */
  canChange: boolean;
  isRemoving: boolean;
  onChange: () => void;
  onRemove: () => void;
}
