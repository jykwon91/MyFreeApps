import { makerOf } from "@/games/wow-forever/crafting/shoppingList";
import { SMELTING_PROFESSION } from "@/games/wow-forever/data/farm/farmConfig";
import { RECIPE_PROFESSION_LABELS } from "@/games/wow-forever/data/recipes/recipesConfig";
import type { CraftRecipe } from "@/games/wow-forever/types/crafting";
import type { FarmCraft } from "@/games/wow-forever/types/farm/farmCraft";
import type { FarmPlanInput } from "@/games/wow-forever/types/farm/farmPlanInput";

function fromRecipe(recipe: CraftRecipe, profession: string, own: boolean): FarmCraft {
  return { profession, own, recipe: recipe.name, reagents: recipe.reagents, count: recipe.creates?.count ?? 1 };
}

/**
 * How the material is crafted: by the recipe's own profession first, then a
 * Mining smelt, then another profession's recipe. Null when nothing makes it.
 */
export function farmCraftOf(itemId: number, { entry, data }: Pick<FarmPlanInput, "entry" | "data">): FarmCraft | null {
  const file = entry.profession === "cooking" ? null : (data.crafting.get(entry.profession)?.file ?? null);
  const own = file ? makerOf(itemId, file.recipes) : undefined;
  if (own) return fromRecipe(own, RECIPE_PROFESSION_LABELS[entry.profession], true);
  const smelt = makerOf(itemId, file?.smelting ?? []);
  if (smelt) return fromRecipe(smelt, SMELTING_PROFESSION, false);
  for (const [profession, crafting] of data.crafting) {
    const other = makerOf(itemId, crafting.file.recipes);
    if (other) return fromRecipe(other, RECIPE_PROFESSION_LABELS[profession], false);
  }
  // A maker the profession's file records that no crafting profession lists (a smelt it doesn't need itself).
  const maker = file?.makers?.[String(itemId)];
  if (!maker) return null;
  return { profession: file?.madeBy[String(itemId)] ?? "", own: false, recipe: "", reagents: maker.reagents, count: maker.count };
}
