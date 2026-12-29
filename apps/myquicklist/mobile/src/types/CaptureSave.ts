/** The Capture box's text and its saves (useCaptureSave). */
export interface CaptureSave {
  draft: string;
  changeDraft: (text: string) => void;
  /** Puts what's in the box on the phone and clears it at once; false if nothing was saved (an empty box, or the outbox full). */
  saveDraft: () => boolean;
  /** Why Save was refused, shown under the box with the words left in it; null when it wasn't. */
  refusal: string | null;
}
