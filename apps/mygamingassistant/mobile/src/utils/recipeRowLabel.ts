import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { learnSummary } from "@mygamingassistant/api-client/wow/lib/recipes/learnSummary";
import type { RecipeMatch } from "@mygamingassistant/api-client/wow/types/recipes/recipeMatch";
import { RECIPES_MESSAGES } from "../constants/wowRecipes";

/**
 * What a closed recipe row says to a screen reader, which cannot see the lines under its title: "Linen Bandage, First Aid 1,
 * Known from the start, uses 1 Linen Cloth". Its state (open or closed) is read separately.
 */
export function recipeRowLabel({ entry, viaReagent }: RecipeMatch): string {
  const reagents = entry.reagents.map((reagent) => `${reagent.count} ${reagent.name}`).join(", ");
  return [
    entry.name,
    `${RECIPE_PROFESSION_LABELS[entry.profession]} ${entry.skill}`,
    learnSummary(entry),
    viaReagent ? `${RECIPES_MESSAGES.uses} ${viaReagent}` : null,
    reagents ? `${RECIPES_MESSAGES.materials}: ${reagents}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
