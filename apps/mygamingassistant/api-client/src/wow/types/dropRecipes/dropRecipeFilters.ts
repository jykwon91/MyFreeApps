import type { CraftingProfession } from "../crafting";
import type { DropRecipeSort } from "./dropRecipeSort";
import type { DropRecipeSource } from "./dropRecipeSource";
import type { DropRecipeTrade } from "./dropRecipeTrade";

/** The Drop-only recipes page's choices, kept in the URL. */
export interface DropRecipeFilters {
  profession: CraftingProfession;
  /** Null = every kind of source. */
  source: DropRecipeSource | null;
  sort: DropRecipeSort;
  /** Null = tradeable and bind-on-pickup both. */
  trade: DropRecipeTrade | null;
  /** The character whose known recipes are crossed out (a Blizzard slug); null = no character. */
  character: string | null;
}
