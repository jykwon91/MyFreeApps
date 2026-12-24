import type { UndoResult } from "./UndoResult";

/** A status change that can still be put back: whose it was, which save it was, and how to put it back. */
export interface UndoHandle {
  personId: string;
  /** The save that made the change: Undo works only while it is still the person's latest. */
  requestId: string;
  run: () => Promise<UndoResult>;
}
