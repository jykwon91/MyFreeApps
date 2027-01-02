import type { RecipeVisibility } from "../types/recipe/recipe-visibility";

/** The recipe a new form starts as: nothing is shared until its owner says so. */
export const DEFAULT_RECIPE_VISIBILITY: RecipeVisibility = "private";

/** The share switch's words, the same on web and phone. Cook notes are never shared, so say so. */
export const RECIPE_VISIBILITY_MESSAGES = {
  label: "Share publicly",
  privateNote: "Only you can see this recipe.",
  sharedBadge: "Shared",
  privateBadge: "Private",
  publicNote: "Anyone can read this recipe, signed out too, with your display name on it. Your cook notes stay private.",
} as const;

/** What a save says when it changed who can read the recipe. */
export const RECIPE_VISIBILITY_CHANGED: Record<RecipeVisibility, string> = {
  public: "Recipe is now shared publicly.",
  private: "Recipe is now private.",
};
