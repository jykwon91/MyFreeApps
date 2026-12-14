/**
 * How the armory words an item's stat lines, and what each one is in the engine's terms.
 *
 * The armory (Blizzard's profile API, as the backend stores a member's sheet) prints its own
 * wording; the engine reads the client's (`backend/scripts/wow_sim_items/wording.py`). Every
 * wording here was checked against the client's numbers for the same stat on items the guild wears:
 * "+10 Hit" is the client's "+10 Hit Rating", "+37 Spell Healing" its "+37 Healing", "+6 Block" its
 * "+6 Block Rating" (the shield's block value is not a stat line), "+1 Physical Damage" its "+1
 * Weapon Damage", "+8 Health Per 5 Sec." its "+8 Health Regeneration", and "+N Bonus Armor" is
 * armor on top of the armory's "N Armor" line. A wording not listed is not read: the item is
 * refused with it, never simulated without it.
 */

/** "+8 Intellect" (and "-5 Spirit"): the item file's primary stat field. */
export const ARMORY_PRIMARY_STAT = /^([+-]\d+) (Strength|Agility|Stamina|Intellect|Spirit)$/;

/** "+11 Shadow Resistance": the item file's resistance field. */
export const ARMORY_RESISTANCE = /^\+(\d+) (Fire|Frost|Nature|Shadow|Arcane) Resistance$/;

/** "+50 Bonus Armor": added to the armory's "N Armor" line. */
export const ARMORY_BONUS_ARMOR = /^\+(\d+) Bonus Armor$/;

/** The armory's "35 Armor" / "2,057 Armor" line. */
export const ARMORY_ARMOR = /^([\d,]+) Armor$/;

/** The rest, each to the client's sentence for the same stat (`$1` is the amount, `$2` a name). */
export const ARMORY_STAT_LINES: readonly (readonly [RegExp, string])[] = [
  [/^\+(\d+) Attack Power$/, '+$1 Attack Power'],
  [/^\+(\d+) Attack Power Vs (Humanoids|Elementals|Demons|Undead|Dragonkin|Beasts)$/, '+$1 Attack Power Vs $2'],
  [/^\+(\d+) Spell Damage Vs (Humanoids|Elementals|Demons|Undead|Dragonkin|Beasts)$/, '+$1 Spell Damage Vs $2'],
  [/^\+(\d+) Hit$/, '+$1 Hit Rating'],
  [/^\+(\d+) Critical Strike$/, '+$1 Critical Strike Rating'],
  [/^\+(\d+) Defense$/, '+$1 Defense Rating'],
  [/^\+(\d+) Dodge$/, '+$1 Dodge Rating'],
  [/^\+(\d+) Parry$/, '+$1 Parry Rating'],
  [/^\+(\d+) Block$/, '+$1 Block Rating'],
  [/^\+(\d+) Block Value$/, '+$1 Block Value'],
  [/^\+(\d+) Expertise$/, '+$1 Expertise Rating'],
  [/^\+(\d+) Spell Power$/, '+$1 Spell Power'],
  [/^\+(\d+) Spell Damage$/, '+$1 Spell Damage'],
  [/^\+(\d+) Spell Healing$/, '+$1 Healing'],
  [/^\+(\d+) Spell Piercing$/, '+$1 Spell Penetration'],
  [/^\+(\d+) (Holy|Fire|Nature|Frost|Shadow|Arcane) Damage$/, '+$1 $2 Spell Damage'],
  [/^\+(\d+) Physical Damage$/, '+$1 Weapon Damage'],
  [/^\+(\d+) Mana Regeneration per 5 sec$/, '+$1 Mana Regeneration'],
  [/^\+(\d+) Health Per 5 Sec\.$/, '+$1 Health Regeneration'],
];
