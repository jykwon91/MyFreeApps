import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";
import type { WowClassId } from "../../data/classes";
import { scorer, scorerWeights } from "../../gear/rankGear";
import { withEquipStats } from "../../gear/withEquipStats";
import { bisTarget } from "../auctionHouse/bisTarget";
import { missesWeightedStats } from "../../scoring/missesWeightedStats";
import type { GearData } from "../../types/gearData";
import type { VerdictScoring } from "../../types/itemCompare/verdictScoring";

/**
 * Score items the way the Best gear page and the Auction house's best-gear badges do: the class's
 * leveling weights below level 60, the spec's level 60 weights at it. Pure.
 */
export function verdictScoring(
  classId: WowClassId,
  specId: string,
  level: number,
  clientBuild: string,
  gear: Pick<GearData, "equipStats" | "facts">,
): VerdictScoring {
  const leveling = level < PRE_RAID_LEVEL;
  const score = scorer({ classId, specId }, leveling);
  const weights = scorerWeights({ classId, specId }, leveling);
  return {
    score: (item) => score(withEquipStats(item, gear.equipStats), clientBuild),
    label: bisTarget(level, classId, specId).label,
    leveling,
    misses: (item) => missesWeightedStats(item, weights),
    requiresOf: (itemId) => gear.facts.get(itemId)?.requires ?? null,
  };
}
