import type { DraftDish } from "./DraftDish";

/** What the owner is adding to a visit that is already saved: dishes still to save, the notes and whether to go back. */
export interface FinishDraft {
  dishes: readonly DraftDish[];
  notes: string;
  wouldReturn: boolean | null;
}
