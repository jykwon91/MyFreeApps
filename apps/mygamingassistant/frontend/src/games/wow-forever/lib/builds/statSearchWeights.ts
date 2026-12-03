import type { StatKey } from "@/games/wow-forever/data/statKeys";
import type { StatWeights } from "@/games/wow-forever/data/weights/statWeights";

/** What the "By stat" list offers besides the item stats themselves. */
export type SearchStat = StatKey | "armor";

const SCHOOL_DAMAGE: readonly StatKey[] = [
  "arcane_spell_damage",
  "fire_spell_damage",
  "frost_spell_damage",
  "holy_spell_damage",
  "nature_spell_damage",
  "shadow_spell_damage",
];
const SCHOOL_RESISTANCE: readonly StatKey[] = [
  "arcane_resistance",
  "fire_resistance",
  "frost_resistance",
  "nature_resistance",
  "shadow_resistance",
];

/** The stats that give the picked one: "spell damage & healing" is also spell damage, and so on. */
function alsoGives(stat: StatKey): StatKey[] {
  if (stat === "spell_damage" || stat === "healing") return ["spell_power"];
  if (SCHOOL_DAMAGE.includes(stat)) return ["spell_power", "spell_damage"];
  if (SCHOOL_RESISTANCE.includes(stat)) return ["all_resistance"];
  return [];
}

/** Score = how much of one stat an item has. */
export function statSearchWeights(stat: SearchStat): StatWeights {
  const none: StatWeights = { stats: {}, armor: 0, meleeWeaponDps: 0, rangedWeaponDps: 0 };
  if (stat === "armor") return { ...none, armor: 1 };
  const stats: StatWeights["stats"] = { [stat]: 1 };
  for (const key of alsoGives(stat)) stats[key] = 1;
  return { ...none, stats };
}
