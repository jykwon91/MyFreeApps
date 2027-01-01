import type { RecipeLearn } from "../../types/crafting";

/** "An enchanter makes it (skill 150); taught by enchanting trainers." */
export function enchanterLine(makes: boolean, skill: number | null, learn: RecipeLearn): string {
  return `${makes ? "An enchanter makes it" : "An enchanter applies it"}${skill ? ` (skill ${skill})` : ""}${learn.source === "trainer" ? "; taught by enchanting trainers." : "."}`;
}
