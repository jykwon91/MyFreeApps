import type { CorrectionItem } from "./correction-item";

/** Mirrors backend ``TurnResponse`` (app/schemas/tutor/session_schemas.py). */
export interface TutorTurn {
  id: string;
  seq: number;
  status: "complete" | "partial" | "failed";
  learner_text: string;
  reply_text: string | null;
  corrections: CorrectionItem[] | null;
  translation_text: string | null;
  created_at: string;
}
