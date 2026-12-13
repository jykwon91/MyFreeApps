import type { CraftRecipe } from "../crafting";
import type { PreBisWay } from "./preBisWay";

/** An enchant (or oil) worth having, with how its recipe is learned. */
export interface PreBisEnchant {
  recipe: CraftRecipe;
  score: number;
  /** Where the formula comes from; empty for trainer recipes and for formulas with no known way. */
  formulaWays: readonly PreBisWay[];
}
