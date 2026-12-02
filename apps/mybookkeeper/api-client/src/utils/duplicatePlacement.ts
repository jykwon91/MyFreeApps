/**
 * How a duplicate pair's rows are filed, for display and comparison.
 *
 * A row's placement is its property or, for a split row (which has no property
 * of its own), its shares. Whose placement a merge keeps when nobody picks is
 * decided by the server (`DuplicatePair.default_property_side`): this file only
 * says whether two placements differ and how to write one.
 */
import { PROPERTY_SPLIT_LABELS } from "../constants/propertySplitLabels";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import type { TransactionPropertySplit } from "../types/transaction/TransactionPropertySplit";

const NO_SHARES: readonly TransactionPropertySplit[] = [];

/** A server that predates split-aware merging sends no shares at all. */
function sharesOf(txn: DuplicateTransaction): readonly TransactionPropertySplit[] {
  return txn.property_splits ?? NO_SHARES;
}

/** What differs between two placements: the property, or the shares and their amounts. */
export function placementKey(txn: DuplicateTransaction): string | null {
  const shares = sharesOf(txn);
  if (shares.length > 0) {
    return `split:${shares.map((share) => `${share.property_id ?? "none"}=${share.amount}`).sort().join(",")}`;
  }
  return txn.property_id;
}

/** "Beach House", or "Split: Beach House 60% / City Loft 40%", or null when it has no placement. */
export function placementLabel(txn: DuplicateTransaction, nameOf: (propertyId: string) => string): string | null {
  const shares = sharesOf(txn);
  if (shares.length === 0) return txn.property_id ? nameOf(txn.property_id) : null;
  const total = shares.reduce((sum, share) => sum + Number(share.amount), 0);
  const parts = shares.map((share) => {
    const name = share.property_id ? nameOf(share.property_id) : PROPERTY_SPLIT_LABELS.unassignedShare;
    return `${name} ${Math.round((Number(share.amount) / total) * 1000) / 10}%`;
  });
  return `Split: ${parts.join(" / ")}`;
}
