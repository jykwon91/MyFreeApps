import type { RecipeSpellFile } from "../../types/character/recipeSpellFile";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The recipe id map, in its own chunk and loaded once (a failed load is tried again next time). */
export const loadRecipeSpells = memoizeUntilFailure<RecipeSpellFile>(() => import("../../data/character/recipeSpells.json").then((module) => module.default.spells));
