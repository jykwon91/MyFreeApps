/**
 * Whether someone's professions let them equip an item with a profession requirement (goggles,
 * Parachute Cloak). `skills` is null when their professions aren't known: nothing is ruled out then,
 * and the item is shown with what it needs. Pure.
 */
import { PROFESSION_SKILL_LINES } from "../../data/professions/professionSkillLines";
import type { CharacterResponse } from "../../types/character/characterResponse";
import type { GearItemFacts } from "../../types/gearItemFacts";
import type { ProfessionSkill } from "../../types/professionSkill";

type Requirement = GearItemFacts["requires"] | undefined;

/** The character's professions, or null when Blizzard didn't send them. */
export function characterSkills({ professions }: Pick<CharacterResponse, "professions">): ProfessionSkill[] | null {
  return professions ? [...professions.primaries, ...professions.secondaries] : null;
}

function held(skill: string, skills: readonly ProfessionSkill[]): ProfessionSkill | undefined {
  const line = (PROFESSION_SKILL_LINES as Readonly<Record<string, number>>)[skill.toLowerCase()];
  return skills.find((s) => s.id === line);
}

/** True when they're known not to have the profession at all: no amount of waiting gets them the item. */
export function lacksProfession(requires: Requirement, skills: readonly ProfessionSkill[] | null): boolean {
  return !!requires && skills !== null && !held(requires.skill, skills);
}

/** True when they're known not to be able to equip it today: no such profession, or not enough skill in it. */
export function lacksSkill(requires: Requirement, skills: readonly ProfessionSkill[] | null): boolean {
  return !!requires && skills !== null && (held(requires.skill, skills)?.skill ?? 0) < requires.rank;
}

export function needsText(requires: NonNullable<Requirement>): string {
  return `Needs ${requires.skill} ${requires.rank}`;
}

/** The badge to show because we can't tell whether they meet it, else null. */
export function unknownNeeds(requires: Requirement, skills: readonly ProfessionSkill[] | null): string | null {
  return requires && skills === null ? needsText(requires) : null;
}
