import { ENCHANTING_SKILL_LINE_ID } from "../../../data/guild/guildHelpConfig";
import type { CraftRecipe, CraftingFile } from "../../../types/crafting";

export interface IndexedRecipe {
  recipe: CraftRecipe;
  professionId: number;
}

export interface RecipeIndex {
  items: ReadonlyMap<number, IndexedRecipe[]>;
  enchants: ReadonlyMap<string, IndexedRecipe[]>;
}

/** Crafted items by item id and enchants by recipe name: how a sim result names what it tried. */
export function indexRecipes(craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>): RecipeIndex {
  const items = new Map<number, IndexedRecipe[]>();
  const enchants = new Map<string, IndexedRecipe[]>();
  for (const [professionId, file] of craftingFiles) {
    for (const recipe of file.recipes) {
      const entry = { recipe, professionId };
      if (recipe.enchant) {
        if (professionId === ENCHANTING_SKILL_LINE_ID) enchants.set(recipe.name, [entry]);
      } else if (recipe.creates) {
        items.set(recipe.creates.id, [...(items.get(recipe.creates.id) ?? []), entry]);
      }
    }
  }
  return { items, enchants };
}
