import type { RecipeSpellFile } from "../../types/character/recipeSpellFile";

let cached: Promise<RecipeSpellFile> | null = null;

/** The recipe id map, in its own chunk and loaded once (a failed load is tried again next time). */
export function loadRecipeSpells(): Promise<RecipeSpellFile> {
  if (!cached) {
    cached = import("../../data/character/recipeSpells.json").then((module) => module.default.spells);
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
