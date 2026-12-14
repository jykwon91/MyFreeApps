/** The fields of a recipe in the website's crafting files the planner reads. */
export interface CraftingRecipe {
  readonly spell: number;
  readonly name: string;
  readonly enchant?: boolean;
  readonly creates?: { readonly id: number; readonly name: string; readonly bop?: boolean };
}
