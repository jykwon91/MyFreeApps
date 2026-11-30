import type { TransactionPropertySplit } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplit";

export interface PropertySplitSummaryProps {
  splits: readonly TransactionPropertySplit[];
  propertyNames: ReadonlyMap<string, string>;
  /** False when there are no properties to change the split to. */
  canChange: boolean;
  isRemoving: boolean;
  onChange: () => void;
  onRemove: () => void;
}
