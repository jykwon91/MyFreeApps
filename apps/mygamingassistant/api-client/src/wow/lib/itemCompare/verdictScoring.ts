import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";
import type { WowClassId } from "../../data/classes";
import type { StatValues } from "../../data/statKeys";
import { scorer } from "../../gear/rankGear";
import { withEquipStats } from "../../gear/withEquipStats";
import { bisTarget } from "../auctionHouse/bisTarget";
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
  equipStats: ReadonlyMap<number, StatValues>,
): VerdictScoring {
  const leveling = level < PRE_RAID_LEVEL;
  const score = scorer({ classId, specId }, leveling);
  return { score: (item) => score(withEquipStats(item, equipStats), clientBuild), label: bisTarget(level, classId, specId).label, leveling };
}
