import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import type { DraftDish } from "./DraftDish";
import type { DraftPhoto } from "./DraftPhoto";
import type { DraftPlace } from "./DraftPlace";

export type VisitDraftAction =
  | { type: "place-chosen"; place: DraftPlace }
  | { type: "place-cleared" }
  | { type: "reaction-set"; reaction: Reaction | null }
  | { type: "dish-added"; dish: DraftDish }
  | { type: "dish-removed"; clientId: string }
  | { type: "photo-added"; photo: DraftPhoto }
  | { type: "photo-removed"; clientId: string }
  | { type: "notes-set"; notes: string }
  | { type: "would-return-set"; wouldReturn: boolean | null };
