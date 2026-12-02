/**
 * Where a duplicate pair's rows are filed, and whose placement a merge keeps.
 *
 * A row's placement is its property or, for a split row (which has no property
 * of its own), its shares. Mirrors the backend's placement_precedence: a
 * placement a person filed wins, the later one when both were; then a split
 * (a deliberate allocation, a person's or a payee rule's); then a single
 * property; then none. Equal ranks keep side A.
 */
import { PROPERTY_SPLIT_LABELS } from "../constants/propertySplitLabels";
import { isSplit } from "./propertySplit";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";

const TIER = { none: 0, single: 1, split: 2, filedByPerson: 3 } as const;

/** What differs between two placements: the property, or the shares and their amounts. */
export function placementKey(txn: DuplicateTransaction): string | null {
  if (isSplit(txn)) {
    return `split:${txn.property_splits.map((share) => `${share.property_id ?? "none"}=${share.amount}`).sort().join(",")}`;
  }
  return txn.property_id;
}

function tierOf(txn: DuplicateTransaction): number {
  if (placementKey(txn) === null) return TIER.none;
  if (txn.filed_by_person_at !== null) return TIER.filedByPerson;
  return isSplit(txn) ? TIER.split : TIER.single;
}

function filedAtMillis(txn: DuplicateTransaction): number {
  return txn.filed_by_person_at === null ? 0 : Date.parse(txn.filed_by_person_at);
}

/** Positive when `b`'s placement outranks `a`'s, negative when `a`'s outranks `b`'s. */
function comparePlacements(a: DuplicateTransaction, b: DuplicateTransaction): number {
  return tierOf(b) - tierOf(a) || filedAtMillis(b) - filedAtMillis(a);
}

/** The side whose placement the merge keeps when nobody picks. */
export function preferredPlacementSide(a: DuplicateTransaction, b: DuplicateTransaction): MergeFieldSide {
  return comparePlacements(a, b) > 0 ? "b" : "a";
}

/** "Beach House", or "Split: Beach House 60% / City Loft 40%", or null when it has no placement. */
export function placementLabel(txn: DuplicateTransaction, nameOf: (propertyId: string) => string): string | null {
  if (!isSplit(txn)) return txn.property_id ? nameOf(txn.property_id) : null;
  const total = txn.property_splits.reduce((sum, share) => sum + Number(share.amount), 0);
  const parts = txn.property_splits.map((share) => {
    const name = share.property_id ? nameOf(share.property_id) : PROPERTY_SPLIT_LABELS.unassignedShare;
    return `${name} ${Math.round((Number(share.amount) / total) * 1000) / 10}%`;
  });
  return `Split: ${parts.join(" / ")}`;
}

/**
 * The picks to send with a merge. The property pick goes only when the person
 * chose a placement other than the one the merge would keep anyway: a hand
 * pick files the merged row as theirs, which an untouched default must not do.
 */
export function mergeOverrides(
  a: DuplicateTransaction,
  b: DuplicateTransaction,
  selections: Record<MergeableField, MergeFieldSide>,
): Partial<Record<MergeableField, MergeFieldSide>> {
  const { property_id: placementPick, ...rest } = selections;
  const chosenByHand = placementKey(a) !== placementKey(b) && placementPick !== preferredPlacementSide(a, b);
  return chosenByHand ? { ...rest, property_id: placementPick } : rest;
}
