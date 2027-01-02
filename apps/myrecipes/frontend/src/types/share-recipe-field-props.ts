import type { RecipeVisibility } from "@myrecipes/api-client/types/recipe/recipe-visibility";

export interface ShareRecipeFieldProps {
  value: RecipeVisibility;
  onChange: (next: RecipeVisibility) => void;
  /** A save is in flight: the switch spins and can't be pressed. */
  isLoading: boolean;
}
