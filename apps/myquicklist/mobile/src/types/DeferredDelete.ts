/** The signed-in app's one delete held back for Undo (DeferredDeleteProvider), shared by every tab. */
export interface DeferredDelete {
  /** Notes hidden while their delete waits, on every tab. */
  hiddenIds: ReadonlySet<string>;
  /** Hides the note and offers Undo; the DELETE goes when the toast goes. Asking again for the same note does nothing. */
  requestDelete: (entryId: string) => void;
  /** Sends a waiting delete now (before signing out); resolves once the server has answered it and any already sent. */
  flush: () => Promise<void>;
}
