import type { LOAD_STATUS } from "../../data/loadStatus";
import type { RecipeEntry } from "./recipeEntry";

export type RecipeBookState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void; retrying: boolean }
  | { status: typeof LOAD_STATUS.ready; entries: readonly RecipeEntry[] };
