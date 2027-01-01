import type { RefObject } from "react";

/** What a page gives its note rows: its one live region, and where focus goes when a row leaves. */
export interface EntryFeedback {
  announce: (text: string) => void;
  /** Where focus goes when no row is left. */
  fallbackFocusRef: RefObject<HTMLElement | null>;
  /**
   * Watches a control whose row an action may remove (useFocusAfterRemoval).
   * Owned by the page, so the watcher outlives the row it watches.
   */
  watchForRemoval: (from: HTMLElement | null) => void;
}
