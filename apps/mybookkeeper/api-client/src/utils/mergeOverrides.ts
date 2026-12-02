import type { DuplicatePair } from "../types/transaction/DuplicatePair";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldOverrides } from "../types/transaction/MergeFieldOverrides";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";
import { placementKey } from "./duplicatePlacement";
import { defaultPropertySide, survivorIsPersonal } from "./mergeDefaults";

/**
 * The picks to send with a merge. The property pick goes only when the person
 * chose a placement other than the one the server's default keeps: a hand pick
 * files the merged row as theirs, which an untouched default must not do. It
 * never goes for a personal survivor, which has no property to take (the
 * dialog doesn't offer one either).
 */
export function mergeOverrides(
  pair: DuplicatePair,
  selections: Record<MergeableField, MergeFieldSide>,
): MergeFieldOverrides {
  const { property_id: placementPick, ...rest } = selections;
  const { transaction_a: a, transaction_b: b } = pair;
  const chosenByHand =
    !survivorIsPersonal(a, b) && placementKey(a) !== placementKey(b) && placementPick !== defaultPropertySide(pair);
  return chosenByHand ? { ...rest, property_id: placementPick } : rest;
}
