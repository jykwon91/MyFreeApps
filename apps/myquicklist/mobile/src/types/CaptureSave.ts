/** The Capture box's text and its saves (useCaptureSave). */
export interface CaptureSave {
  draft: string;
  changeDraft: (text: string) => void;
  /** Sends what's in the box and clears it at once; false if there was nothing to send. */
  saveDraft: () => boolean;
  /** Notes that failed while the box held newer words, oldest first. */
  failedNotes: readonly string[];
  retryingNotes: ReadonlySet<string>;
  retry: (text: string) => void;
}
