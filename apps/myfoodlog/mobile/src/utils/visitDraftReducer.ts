import { MAX_DISHES_PER_VISIT, MAX_PHOTOS_PER_VISIT } from "@myfoodlog/api-client/constants/limits";
import type { VisitDraft } from "../types/VisitDraft";
import type { VisitDraftAction } from "../types/VisitDraftAction";

export const EMPTY_VISIT_DRAFT: VisitDraft = { place: null, reaction: null, dishes: [], photos: [], notes: "", wouldReturn: null };

/** Whether the form holds anything the owner would lose by leaving. */
export function isDraftStarted(draft: VisitDraft): boolean {
  return draft.place !== null || draft.reaction !== null || draft.dishes.length > 0 || draft.photos.length > 0 || draft.notes.trim() !== "" || draft.wouldReturn !== null;
}

export function visitDraftReducer(draft: VisitDraft, action: VisitDraftAction): VisitDraft {
  switch (action.type) {
    case "place-chosen":
      return { ...draft, place: action.place };
    case "place-cleared":
      return { ...draft, place: null };
    case "reaction-set":
      return { ...draft, reaction: action.reaction };
    case "dish-added":
      return draft.dishes.length >= MAX_DISHES_PER_VISIT ? draft : { ...draft, dishes: [...draft.dishes, action.dish] };
    case "dish-removed":
      return { ...draft, dishes: draft.dishes.filter((dish) => dish.client_id !== action.clientId) };
    case "photo-added":
      return draft.photos.length >= MAX_PHOTOS_PER_VISIT ? draft : { ...draft, photos: [...draft.photos, action.photo] };
    case "photo-removed":
      return { ...draft, photos: draft.photos.filter((photo) => photo.client_id !== action.clientId) };
    case "notes-set":
      return { ...draft, notes: action.notes };
    case "would-return-set":
      return { ...draft, wouldReturn: action.wouldReturn };
  }
}
