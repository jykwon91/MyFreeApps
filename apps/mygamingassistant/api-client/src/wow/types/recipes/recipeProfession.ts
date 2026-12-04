import type { CraftingProfession } from "../crafting";

/** A profession with recipes on the Recipes page: the crafting ones, plus Cooking. */
export type RecipeProfession = CraftingProfession | "cooking";
