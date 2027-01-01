/** Facts about the character that several checks ask. Pure. */
import { recipeSpellIn } from "../character/recipeSpellIn";
import { PROFESSION_SKILL_LINES } from "../../data/professions/professionSkillLines";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { InventoryEntry } from "../../types/advisor/inventoryEntry";
import type { CharacterProfession } from "../../types/character/characterProfession";
import type { CharacterResponse } from "../../types/character/characterResponse";

export function fullName(character: Pick<CharacterResponse, "name" | "surname">): string {
  return [character.name, character.surname].filter(Boolean).join(" ");
}

export function allProfessions(character: CharacterResponse): CharacterProfession[] {
  const { professions } = character;
  return professions ? [...professions.primaries, ...professions.secondaries] : [];
}

/** The character's skill in one of our profession ids ("tailoring"), or null when they don't have it. */
export function professionOf(character: CharacterResponse, profession: string): CharacterProfession | null {
  const line = (PROFESSION_SKILL_LINES as Readonly<Record<string, number>>)[profession];
  return allProfessions(character).find((p) => p.id === line) ?? null;
}

/** Recipe spells the character knows: Blizzard's list, plus what the addon saw in a profession window. */
export function knownSpells({ character, log, recipeSpells }: Pick<AdvisorInput, "character" | "log" | "recipeSpells">): ReadonlySet<number> {
  const blizzard = allProfessions(character).flatMap((p) => p.recipes.flatMap((r) => recipeSpellIn(recipeSpells, r.id) ?? []));
  return new Set([...blizzard, ...(log?.known ?? [])]);
}

/** Lower-cased names of the known recipes (Cooking recipes have no spell in our data). */
export function knownRecipeNames(character: CharacterResponse): ReadonlySet<string> {
  return new Set(allProfessions(character).flatMap((p) => p.recipes.map((r) => r.name.toLowerCase())));
}

/** How many are in the bags, bank and mail; null when the bags aren't known. */
export function ownedCount({ bags }: Pick<AdvisorInput, "bags">, itemId: number): number | null {
  if (!bags) return null;
  const entry: InventoryEntry | undefined = bags.items[itemId];
  return entry ? entry.bags + entry.bank + entry.mail : 0;
}

/** "3 in the bank, 1 in your bags". */
export function whereText(entry: InventoryEntry): string {
  const places = [
    [entry.bags, "in your bags"],
    [entry.bank, "in the bank"],
    [entry.mail, "in the mail"],
  ] as const;
  return places.filter(([count]) => count > 0).map(([count, where]) => `${count} ${where}`).join(", ");
}
