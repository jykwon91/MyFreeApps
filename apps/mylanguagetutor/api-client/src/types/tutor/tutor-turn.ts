import type { StoredCorrections } from "./stored-corrections";

/** Mirrors backend ``TurnResponse`` (app/schemas/tutor/session_schemas.py). */
export interface TutorTurn {
  id: string;
  seq: number;
  status: "complete" | "partial" | "failed";
  learner_text: string;
  reply_text: string | null;
  /** What the review saved for the turn; null for a turn cut off before it ran. */
  corrections: StoredCorrections | null;
  translation_text: string | null;
  created_at: string;
}
