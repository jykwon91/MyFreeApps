import { MERGEABLE_FIELDS } from "../constants/mergeableTransactionFields";
import { PERSONAL_TRANSACTION_SCOPE } from "../constants/transactionScopes";
import type { DuplicatePair } from "../types/transaction/DuplicatePair";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";
import { placementKey } from "./duplicatePlacement";

/** A field's value as text, or null when the row has none. The property field is the row's whole placement, a split's shares included. */
export function getRawValue(field: MergeableField, txn: DuplicateTransaction): string | null {
  if (field === "property_id") return placementKey(txn);
  return txn[field] as string | null;
}

export function computeSurvivingId(
  txnA: DuplicateTransaction,
  txnB: DuplicateTransaction,
): "a" | "b" {
  let countA = 0;
  let countB = 0;
  for (const field of MERGEABLE_FIELDS) {
    if (getRawValue(field, txnA) !== null) countA++;
    if (getRawValue(field, txnB) !== null) countB++;
  }
  return countA >= countB ? "a" : "b";
}

/** A personal survivor has no property, so whatever placement a merge picks is dropped from it. */
export function survivorIsPersonal(txnA: DuplicateTransaction, txnB: DuplicateTransaction): boolean {
  const survivor = computeSurvivingId(txnA, txnB) === "a" ? txnA : txnB;
  return survivor.transaction_scope === PERSONAL_TRANSACTION_SCOPE;
}

/** The side whose placement the merge keeps when nobody picks: the server's call, "a" from one that doesn't say. */
export function defaultPropertySide(pair: DuplicatePair): MergeFieldSide {
  return pair.default_property_side ?? "a";
}

/**
 * The fields the two sides disagree on: the only ones worth choosing between.
 * The property is left out when the merged row will be personal, which has none.
 */
export function differingFields(txnA: DuplicateTransaction, txnB: DuplicateTransaction): MergeableField[] {
  const personal = survivorIsPersonal(txnA, txnB);
  return MERGEABLE_FIELDS.filter((field) => {
    if (field === "property_id" && personal) return false;
    const rawA = getRawValue(field, txnA);
    const rawB = getRawValue(field, txnB);
    return !(rawA === null && rawB === null) && rawA !== rawB;
  });
}

export function computeDefaults(pair: DuplicatePair): Record<MergeableField, MergeFieldSide> {
  const { transaction_a: txnA, transaction_b: txnB } = pair;
  const result = {} as Record<MergeableField, MergeFieldSide>;

  for (const field of MERGEABLE_FIELDS) {
    const valA = getRawValue(field, txnA);
    const valB = getRawValue(field, txnB);

    if (valA === valB) {
      result[field] = "a";
      continue;
    }

    switch (field) {
      case "transaction_date": {
        result[field] = (valA ?? "") <= (valB ?? "") ? "a" : "b";
        break;
      }
      case "amount": {
        result[field] = "a";
        break;
      }
      case "category": {
        if (valA && valA !== "uncategorized") result[field] = "a";
        else if (valB && valB !== "uncategorized") result[field] = "b";
        else result[field] = "a";
        break;
      }
      case "vendor":
      case "description": {
        if (valA && valB) result[field] = valA.length >= valB.length ? "a" : "b";
        else result[field] = valA ? "a" : "b";
        break;
      }
      case "property_id": {
        result[field] = defaultPropertySide(pair);
        break;
      }
      case "payment_method":
      case "channel": {
        result[field] = valA ? "a" : "b";
        break;
      }
    }
  }

  return result;
}
