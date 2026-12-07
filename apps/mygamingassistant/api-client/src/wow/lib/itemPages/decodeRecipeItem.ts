import { RECIPE_ITEM_FLAG } from "../../data/itemPages/recipeItemFlags";
import type { RecipeItem } from "../../types/itemPages/recipeItem";
import type { RecipeItemFile } from "../../types/itemPages/recipeItemFile";

/** The recipe item's tooltip data from the generated file, or null when the item teaches no recipe. */
export function decodeRecipeItem(itemId: number, file: RecipeItemFile): RecipeItem | null {
  const row = file.items[String(itemId)];
  if (!row) return null;
  const [name, profession, skill, flags, recipeName, creates, reagents] = row;
  return {
    itemId,
    name,
    profession,
    skill,
    estimated: (flags & RECIPE_ITEM_FLAG.estimated) !== 0,
    bop: (flags & RECIPE_ITEM_FLAG.bop) !== 0,
    recipeName,
    creates: creates ? { id: creates[0], name: creates[1] } : null,
    reagents: reagents.map(([id, count]) => ({ id, name: file.reagents[String(id)], count })),
  };
}
