import type { WowClassId } from "../../data/classes";
import {
  SURVIVE_ARMOR_WEIGHT,
  SURVIVE_DAMAGE_SHARE,
  SURVIVE_HEALTH_WEIGHT,
} from "../../data/builds/playstyleWeights";
import { LEVELING_WEIGHTS } from "../../data/weights/levelingWeights";
import { STAT_KEYS } from "../../data/statKeys";
import type { StatWeights } from "../../data/weights/statWeights";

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
