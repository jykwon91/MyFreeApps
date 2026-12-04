import type { CraftRecipe } from "../crafting";
import type { EnchantEffect } from "./enchantEffect";

/** An Enchanting recipe with what its tooltip adds. */
export interface ScoredEnchant {
  recipe: CraftRecipe;
  effect: EnchantEffect;
}
