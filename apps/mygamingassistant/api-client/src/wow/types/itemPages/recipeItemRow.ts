import type { CraftingProfession } from "../crafting";

/**
 * One recipe item in the generated recipeItems.json (see `recipe_items` in scripts/wow_professions/abilities.py):
 * `[item name, profession, skill, flags, recipe name, [made item id, name] | null, [[reagent id, count], ...]]`.
 */
export type RecipeItemRow = readonly [
  name: string,
  profession: CraftingProfession,
  skill: number,
  flags: number,
  recipeName: string,
  creates: readonly [id: number, name: string] | null,
  reagents: readonly (readonly [id: number, count: number])[],
];
