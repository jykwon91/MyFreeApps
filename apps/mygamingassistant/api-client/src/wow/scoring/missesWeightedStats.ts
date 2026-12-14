import { isRangedWeaponSlot } from "../data/itemSlots";
import type { StatKey } from "../data/statKeys";
import type { StatWeights } from "../data/weights/statWeights";
import type { ClientItem } from "../types/clientItem";

/** The stats a caster weapon's unlisted spell power would be. */
const SPELL_POWER_STATS: readonly StatKey[] = [
  "spell_power",
  "spell_damage",
  "healing",
  "arcane_spell_damage",
  "fire_spell_damage",
  "frost_spell_damage",
  "holy_spell_damage",
  "nature_spell_damage",
  "shadow_spell_damage",
];

/**
 * True when the game files leave out a number of this weapon that these weights count, so its score
 * is only a floor: nothing can be called an upgrade over it. Pure.
 */
export function missesWeightedStats(
  item: Pick<ClientItem, "slot" | "damageUnknown" | "spellPowerUnknown">,
  weights: StatWeights,
): boolean {
  const dpsWeight = isRangedWeaponSlot(item.slot) ? weights.rangedWeaponDps : weights.meleeWeaponDps;
  if (item.damageUnknown && dpsWeight > 0) return true;
  return item.spellPowerUnknown && SPELL_POWER_STATS.some((stat) => (weights.stats[stat] ?? 0) > 0);
}
