import type { Transaction } from "../types/transaction/transaction";
import type { TransactionSelectionRef } from "../types/transaction/TransactionSelectionRef";
import { isSplit } from "./propertySplit";
import { needsPropertyToApprove } from "./transactionScopeRules";

export function toSelectionRef({ id, property_id, property_splits, transaction_scope, status }: Transaction): TransactionSelectionRef {
  return { id, property_id, is_split: isSplit({ property_splits }), transaction_scope, status };
}

/** Whether the row has a property: its own, or a split across several. */
export function hasProperty(ref: TransactionSelectionRef): boolean {
  return ref.property_id !== null || ref.is_split;
}

/** Whether the row is filed as approving needs: under a property, or split across several; personal spending needs neither. */
export function isFiledForApproval(ref: TransactionSelectionRef): boolean {
  return !needsPropertyToApprove(ref.transaction_scope) || hasProperty(ref);
}

export function refsById(refs: readonly TransactionSelectionRef[]): Map<string, TransactionSelectionRef> {
  return new Map(refs.map((ref) => [ref.id, ref]));
}
