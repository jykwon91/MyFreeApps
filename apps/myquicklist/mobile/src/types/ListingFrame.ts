import type { EntryRowContext } from "./EntryRowContext";

/** What every listing on a screen shares: the rows' context, and which notes are hidden behind an Undo. */
export interface ListingFrame {
  rows: EntryRowContext;
  hiddenIds: ReadonlySet<string>;
}
