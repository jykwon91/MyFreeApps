import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import type { DraftDish } from "./DraftDish";
import type { DraftPhoto } from "./DraftPhoto";
import type { DraftPlace } from "./DraftPlace";

/** The visit being logged, as the form holds it before Save. */
export interface VisitDraft {
  place: DraftPlace | null;
  reaction: Reaction | null;
  dishes: readonly DraftDish[];
  photos: readonly DraftPhoto[];
  notes: string;
  wouldReturn: boolean | null;
}
