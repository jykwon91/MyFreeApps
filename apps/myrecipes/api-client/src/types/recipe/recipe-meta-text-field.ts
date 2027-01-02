import type { RecipeMetaValues } from "./recipe-meta-values";

/** The recipe details typed as text: everything in the details form but the share switch. */
export type RecipeMetaTextField = Exclude<keyof RecipeMetaValues, "visibility">;
