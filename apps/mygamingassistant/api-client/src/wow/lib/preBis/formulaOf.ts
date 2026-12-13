import type { RecipeLearn } from "../../types/crafting";

/** The formula / pattern item that teaches a recipe, when one does. */
export function formulaOf(learn: RecipeLearn): { itemId: number; name: string; bindsOnPickup: boolean } | null {
  return learn.source === "item" ? { itemId: learn.itemId, name: learn.item, bindsOnPickup: learn.bop === true } : null;
}

export function learnSkill(learn: RecipeLearn): number | null {
  return "skill" in learn && typeof learn.skill === "number" ? learn.skill : null;
}
