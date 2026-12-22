import type { AskFailure } from "./askFailure";
import type { AskPhase } from "./askPhase";
import type { AskTurnView } from "./askTurnView";

/** `useAskChat`: the thread, what's happening now and the controls. */
export interface AskChatState {
  turns: AskTurnView[];
  phase: AskPhase;
  /** When the answer being worked on started (for "Still working"); null when idle. */
  busySince: number | null;
  /** Step lines for the answer being worked on ("Searching the map for …"). */
  steps: string[];
  /** The question that failed, and why; Retry asks it again. */
  failure: AskFailure | null;
  failedQuestion: string | null;
  /** The composer's text (a cancelled question comes back here). */
  draft: string;
  setDraft: (text: string) => void;
  /** The server asked for a wait (Retry-After, or the daily cap): no question is sent until it is over. */
  blocked: boolean;
  /** Answers received so far in this visit: only ever goes up, so a screen reader can tell a new answer from an old one. */
  answered: number;
  /** The chat has as many questions as one conversation allows. */
  full: boolean;
  /** "New chat" was just pressed and can be undone. */
  canUndo: boolean;
  ask: (question: string) => void;
  retry: () => void;
  cancel: () => void;
  newChat: () => void;
  undoNewChat: () => void;
}
