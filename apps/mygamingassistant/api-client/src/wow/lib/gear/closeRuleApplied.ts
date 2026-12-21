import { TOP_PICK_PERCENT } from "../../data/builds/buildsConfig";
import type { RankedGearItem } from "../../types/rankedGearItem";

/** True for the first row of a slot when the second row scores above it, so the close rule put the first there. */
export function closeRuleApplied(top: readonly RankedGearItem[], index: number): boolean {
  return index === 0 && top.length >= 2 && top[1].pctOfBest > TOP_PICK_PERCENT;
}
