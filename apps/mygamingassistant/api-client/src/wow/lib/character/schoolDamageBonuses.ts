import { SPELL_SCHOOLS } from "../../data/character/characterStatsConfig";
import type { CharacterItem } from "../../types/character/characterItem";
import type { SpellSchool } from "../../types/character/spellSchool";

/** "+33 Shadow Damage", or the same on an "Enchanted: " line. */
const SCHOOL_DAMAGE = /^(?:Enchanted: )?\+(\d+) ([A-Za-z]+) (?:Spell )?Damage$/;

/**
 * What the worn gear adds to each school's damage. Blizzard's spell power leaves these out,
 * so they're read from the items' own tooltip lines.
 */
export function schoolDamageBonuses(items: readonly CharacterItem[]): ReadonlyMap<SpellSchool, number> {
  const bonuses = new Map<SpellSchool, number>();
  for (const item of items) {
    for (const text of [...item.stats.map((stat) => stat.text), ...item.enchantments]) {
      const match = SCHOOL_DAMAGE.exec(text);
      const school = SPELL_SCHOOLS.find((each) => each === match?.[2]);
      if (match && school) bonuses.set(school, (bonuses.get(school) ?? 0) + Number(match[1]));
    }
  }
  return bonuses;
}
