import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";

/** What can be done to a note, by id, for every row on a screen (useEntryActions). */
export interface EntryActions {
  move: (entryId: string, listId: string) => void;
  setDone: (entryId: string, done: boolean) => void;
  setTag: (entryId: string, tag: ConsumeTag | null) => void;
  retrySort: (entryId: string) => void;
  /** Notes whose "Try sorting again" is on its way. */
  retryingIds: ReadonlySet<string>;
}
