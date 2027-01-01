/** What a note row offers, for its screen-reader actions. */
export interface EntryRowCapabilities {
  isUnsaved: boolean;
  /** Still on the phone: it can be deleted, and nothing else until it syncs. */
  isQueued: boolean;
  /** The one-tap guess's accessible name ("Move to Groceries"), or null when there's no guess. */
  confirmLabel: string | null;
  /** Shows "Try sorting again": unsorted with an error, or stalled. */
  canRetry: boolean;
  isChecklist: boolean;
  isConsume: boolean;
  isDone: boolean;
}
