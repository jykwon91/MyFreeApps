import { DISH_NAME_MAX_LENGTH, MAX_DISHES_PER_VISIT } from "@myfoodlog/api-client/constants/limits";
import type { DishExtractionResponse } from "@myfoodlog/api-client/types/dish-extraction/dish-extraction-response";
import { cutText } from "@platform/core/utils/cutText";
import type { FinishDraft } from "../types/FinishDraft";
import { singleLine } from "./controlCharacters";
import { joinNotes } from "./joinNotes";
import { newClientId } from "./newClientId";
import { wouldReturnOf } from "./wouldReturnOf";

/**
 * What the server suggested, added to the form for the owner to look over: nothing is saved here. New dishes go after
 * the ones already added, within what a visit holds (`alreadySaved` counts the visit's saved dishes). Notes are added to
 * what is typed, never over it, and an answer to Would you go back? only fills the question while it is unanswered.
 */
export function applyExtraction(draft: FinishDraft, response: DishExtractionResponse, alreadySaved: number): FinishDraft & { added: number } {
  const room = Math.max(0, MAX_DISHES_PER_VISIT - alreadySaved - draft.dishes.length);
  const suggested = response.dishes
    .map((dish) => ({ client_id: newClientId(), name: cutText(singleLine(dish.name), DISH_NAME_MAX_LENGTH) ?? "", reaction: dish.reaction, order_again: dish.order_again }))
    .filter((dish) => dish.name !== "")
    .slice(0, room);
  return {
    dishes: [...draft.dishes, ...suggested],
    notes: joinNotes(draft.notes, response.notes ?? ""),
    wouldReturn: draft.wouldReturn ?? wouldReturnOf(response.would_return),
    added: suggested.length,
  };
}
