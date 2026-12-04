import type { CharacterDefenseStats } from "./characterDefenseStats";
import type { CharacterMeleeStats } from "./characterMeleeStats";
import type { CharacterRangedStats } from "./characterRangedStats";
import type { CharacterResistances } from "./characterResistances";
import type { CharacterSpellStats } from "./characterSpellStats";
import type { CharacterStatValue } from "./characterStatValue";

/** The character pane's numbers, Blizzard's own totals at the last log out. */
export interface CharacterStats {
  health: number;
  power: number;
  /** "Mana", "Rage", "Energy". */
  power_type: string;
  strength: CharacterStatValue;
  agility: CharacterStatValue;
  stamina: CharacterStatValue;
  intellect: CharacterStatValue;
  spirit: CharacterStatValue;
  melee: CharacterMeleeStats;
  ranged: CharacterRangedStats;
  spell: CharacterSpellStats;
  defenses: CharacterDefenseStats;
  resistances: CharacterResistances;
  /** Percent of normal run speed. */
  movement_speed: number;
}
