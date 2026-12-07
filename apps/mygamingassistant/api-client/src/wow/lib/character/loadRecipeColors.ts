import type { RecipeColors } from "../../types/character/recipeColors";

/** The small recipe-colour file (~40 KB), loaded when a crafting card opens instead of a profession's whole recipe file. */
export async function loadRecipeColors(): Promise<RecipeColors> {
  return (await import("../../data/character/recipeColors.json")).default.colors;
}
