import type { CorrectionItem } from "../tutor/correction-item";

/** One learner utterance and the tutor's answer, as the screen shows them. */
export interface TranscriptEntry {
  /** Client-side key (stable before the server assigns a turn id). */
  key: string;
  /** The server's id for the turn, once ``turn.started`` arrives; what a correction report names. */
  turnId: string | null;
  learnerText: string;
  replyText: string;
  translation: string | null;
  corrections: CorrectionItem[];
  retryPrompt: string | null;
  /** ``pending`` until ``done``; ``partial`` = cut off mid-reply. */
  status: "pending" | "complete" | "partial" | "failed";
  /** The whole reply arrived but the stream ended before its corrections and translation. */
  correctionsMissing: boolean;
}
