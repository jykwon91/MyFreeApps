import type { CharacterRecipe } from "./characterRecipe";
import type { SkillColor } from "../gathering/skillColor";

/** Known recipes of one colour at the character's skill; `color` null = recipes we can't colour. */
export interface KnownRecipeGroup {
  color: SkillColor | null;
  recipes: CharacterRecipe[];
}
