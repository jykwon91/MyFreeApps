import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { TransactionPropertySplit } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplit";
import type { TransactionPropertySplitRequest } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplitRequest";

export interface PropertySplitEditorProps {
  /** The transaction's saved amount, which the shares must add up to. */
  amount: string;
  properties: readonly Property[];
  splits: readonly TransactionPropertySplit[];
  isSaving: boolean;
  onSave: (request: TransactionPropertySplitRequest) => void;
  onCancel: () => void;
}
