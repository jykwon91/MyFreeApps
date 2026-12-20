import type { LOAD_STATUS } from "../../data/loadStatus";
import type { DropRecipe } from "./dropRecipe";

export type DropRecipesState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void; retrying: boolean }
  | { status: typeof LOAD_STATUS.ready; recipes: readonly DropRecipe[] };
