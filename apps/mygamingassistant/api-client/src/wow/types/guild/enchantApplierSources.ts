import type { CraftRecipe } from "../crafting";
import type { EnchantApplier } from "./enchantApplier";

/** What ranks the armor enchants that aren't Enchanting recipes. */
export interface EnchantApplierSources {
  appliers: readonly EnchantApplier[];
  /** Leatherworking's recipes, for a kit's materials. */
  kitRecipes: readonly CraftRecipe[];
  /**
   * Offer what no chosen crafter makes: quest and vendor enchants, and kits nobody knows. False when the
   * list is one member's crafts ("Made by").
   */
  includeUncrafted: boolean;
}
