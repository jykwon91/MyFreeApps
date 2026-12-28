import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";

/** What every row in a listing shares: the lists, which notes are stalled, and how to delete one. */
export interface EntryRowContext {
  /** In sort order, as GET /lists returns them: the move sheet's order on every screen. */
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  /** client_ids of notes still sorting after the polling window. */
  stalledIds: ReadonlySet<string>;
  requestDelete: (entryId: string) => void;
}
