import { recipeSpell } from "../character/recipeSpell";
import { myProfessionFrom } from "./myProfessionFrom";
import type { CharacterResponse } from "../../types/character/characterResponse";
import type { CraftingProfession } from "../../types/crafting";
import type { MyProfession } from "../../types/trainers/myProfession";

/** The character's skill and known recipes in `profession` (see `myProfessionFrom`), with the recipe id map the website loads up front. */
export function myProfession(character: CharacterResponse, profession: CraftingProfession): MyProfession | null {
  return myProfessionFrom(character, profession, recipeSpell);
}
