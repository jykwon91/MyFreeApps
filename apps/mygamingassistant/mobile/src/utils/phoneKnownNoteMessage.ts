import { knownNoteMessage } from "@mygamingassistant/api-client/wow/lib/dropRecipes/knownNoteMessage";
import type { KnownRecipesState } from "@mygamingassistant/api-client/wow/types/dropRecipes/knownRecipesState";
import { DROP_RECIPES_MESSAGES } from "../constants/wowDropRecipes";

/** The line under the profession for `state`: the website's words, except where they say a recipe is crossed out, which the phone marks "Known" instead. */
export function phoneKnownNoteMessage(state: KnownRecipesState, profession: string): string | null {
  switch (state.kind) {
    case "ready":
      return DROP_RECIPES_MESSAGES.knownReady(state.mine.characterName, profession, state.mine.skill, state.mine.maxSkill);
    case "not-learned":
      return DROP_RECIPES_MESSAGES.knownNotLearned(state.characterName, profession);
    default:
      return knownNoteMessage(state, profession);
  }
}
