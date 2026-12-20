import { guideProfession } from "../character/characterProfessions";
import type { CharacterResponse } from "../../types/character/characterResponse";
import type { CraftingProfession } from "../../types/crafting";
import type { MyProfession } from "../../types/trainers/myProfession";

/**
 * The character's skill and known recipes in `profession`, or null when they haven't learned it (or Blizzard didn't send their
 * professions). First Aid is a secondary profession, so both lists are read. `spellOf` maps Blizzard's recipe ids to our recipe
 * spells (null for one our data doesn't know), so a caller chooses how the id map is loaded.
 */
export function myProfessionFrom(
  character: CharacterResponse,
  profession: CraftingProfession,
  spellOf: (recipeId: number) => number | null,
): MyProfession | null {
  const professions = character.professions;
  const learned = [...(professions?.primaries ?? []), ...(professions?.secondaries ?? [])].find((p) => guideProfession(p.id) === profession);
  if (!learned) return null;
  const knownSpells = new Set<number>();
  for (const recipe of learned.recipes) {
    const spell = spellOf(recipe.id);
    if (spell !== null) knownSpells.add(spell);
  }
  return {
    characterName: [character.name, character.surname].filter(Boolean).join(" "),
    skill: learned.skill,
    maxSkill: learned.max_skill,
    knownSpells,
  };
}
