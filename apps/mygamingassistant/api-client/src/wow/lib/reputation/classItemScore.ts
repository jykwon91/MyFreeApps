import { LEVELING_SPEC_ID, type WowClassId } from "../../data/classes";
import { STATS_EVERY_CLASS_WANTS } from "../../data/reputation/reputationConfig";
import type { StatValues } from "../../data/statKeys";
import { scorer } from "../../gear/rankGear";
import { withEquipStats } from "../../gear/withEquipStats";
import type { ItemScorer } from "../../types/itemCompare/itemScorer";

/**
 * What an item is worth to a class with its leveling weights (any stat it wants at any level), counting
 * its Equip spell's stats and leaving out the stats every class wants — so a melee ring's Stamina
 * doesn't make it a caster's.
 */
export function classItemScore(
  classId: WowClassId,
  clientBuild: string,
  equipStats: ReadonlyMap<number, StatValues>,
): ItemScorer {
  const score = scorer({ classId, specId: LEVELING_SPEC_ID }, true);
  return (item) => {
    const stats = { ...withEquipStats(item, equipStats).stats };
    for (const key of STATS_EVERY_CLASS_WANTS) delete stats[key];
    return score({ ...item, stats }, clientBuild);
  };
}
