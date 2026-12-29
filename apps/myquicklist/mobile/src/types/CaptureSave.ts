/** The Capture box's text and its saves (useCaptureSave). */
export interface CaptureSave {
  draft: string;
  changeDraft: (text: string) => void;
  /** Saves what's in the box; false if nothing was saved (an empty box, the outbox full, or a save already going). */
  saveDraft: () => boolean;
  /** Why Save was refused, shown under the box with the words left in it; null when it wasn't. */
  refusal: string | null;
  /** A save is going and the words stay in the box until it's safe: the box takes no typing. */
  isLocked: boolean;
  /** The phone couldn't store the note and it's being sent straight away: Save shows "Saving…". */
  isSendingNow: boolean;
}
