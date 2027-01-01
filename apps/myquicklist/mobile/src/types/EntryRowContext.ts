import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { OutboxStatus } from "@platform/core/types/outbox/outbox-status";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import type { EntryActions } from "./EntryActions";
import type { EntrySheetTarget } from "./EntrySheetTarget";

/** What every row on a screen shares: the lists, which notes are stalled, the actions, and the screen's one sheet. */
export interface EntryRowContext {
  /** In sort order, as GET /lists returns them: the move sheet's order on every screen. */
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  /** client_ids of notes still sorting after the polling window. */
  stalledIds: ReadonlySet<string>;
  /** client_id to outbox state for notes still on the phone (not the one on its way now). */
  waitingStates: ReadonlyMap<string, OutboxStatus>;
  actions: EntryActions;
  requestDelete: (entryId: string) => void;
  openSheet: (entry: Entry, sheet: EntrySheetTarget["sheet"]) => void;
}
