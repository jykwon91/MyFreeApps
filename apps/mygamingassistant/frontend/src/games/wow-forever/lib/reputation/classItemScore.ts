import { LEVELING_SPEC_ID, type WowClassId } from "@/games/wow-forever/data/classes";
import { STATS_EVERY_CLASS_WANTS } from "@/games/wow-forever/data/reputation/reputationConfig";
import type { StatValues } from "@/games/wow-forever/data/statKeys";
import { scorer } from "@/games/wow-forever/gear/rankGear";
import { withEquipStats } from "@/games/wow-forever/gear/withEquipStats";
import type { ItemScorer } from "@/games/wow-forever/types/itemCompare/itemScorer";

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
