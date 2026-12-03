import type { WowClassId } from "@/games/wow-forever/data/classes";
import {
  SURVIVE_ARMOR_WEIGHT,
  SURVIVE_DAMAGE_SHARE,
  SURVIVE_HEALTH_WEIGHT,
} from "@/games/wow-forever/data/builds/playstyleWeights";
import { LEVELING_WEIGHTS } from "@/games/wow-forever/data/weights/levelingWeights";
import { STAT_KEYS } from "@/games/wow-forever/data/statKeys";
import type { StatWeights } from "@/games/wow-forever/data/weights/statWeights";

/** Stamina, health and armor, plus a small share of the class's leveling weights. */
export function surviveWeights(classId: WowClassId): StatWeights {
  const base = LEVELING_WEIGHTS[classId];
  const stats: StatWeights["stats"] = {};
  for (const key of STAT_KEYS) {
    const weight = base.stats[key];
    if (weight !== undefined) stats[key] = weight * SURVIVE_DAMAGE_SHARE;
  }
  return {
    stats: { ...stats, stamina: 1, health: SURVIVE_HEALTH_WEIGHT },
    armor: SURVIVE_ARMOR_WEIGHT,
    meleeWeaponDps: base.meleeWeaponDps * SURVIVE_DAMAGE_SHARE,
    rangedWeaponDps: base.rangedWeaponDps * SURVIVE_DAMAGE_SHARE,
  };
}
