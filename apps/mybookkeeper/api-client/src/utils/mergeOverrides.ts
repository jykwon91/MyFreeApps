import type { DuplicatePair } from "../types/transaction/DuplicatePair";
import type { MergeableField } from "../types/transaction/MergeableField";
import type { MergeFieldOverrides } from "../types/transaction/MergeFieldOverrides";
import type { MergeFieldSide } from "../types/transaction/MergeFieldSide";
import { placementKey } from "./duplicatePlacement";
import { survivorIsPersonal } from "./mergeDefaults";

/**
 * The picks to send with a merge. When the two placements differ the property
 * pick always goes: it is what the preview showed, so the merge does that even
 * if the rows changed since the dialog loaded. The server, not the client,
 * decides whether it was a hand pick (one other than its own default) and so
 * files the merged row as the person's. The pick never goes for a personal
 * survivor, which has no property to take (the dialog doesn't offer one either).
 */
export function mergeOverrides(
  pair: DuplicatePair,
  selections: Record<MergeableField, MergeFieldSide>,
): MergeFieldOverrides {
  const { property_id: placementPick, ...rest } = selections;
  const { transaction_a: a, transaction_b: b } = pair;
  const hasPlacementChoice = !survivorIsPersonal(a, b) && placementKey(a) !== placementKey(b);
  return hasPlacementChoice ? { ...rest, property_id: placementPick } : rest;
}
