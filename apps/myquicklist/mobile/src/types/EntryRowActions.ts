import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";

/** What a note row can do (useEntryRowActions). */
export interface EntryRowActions {
  move: (listId: string) => void;
  setDone: (done: boolean) => void;
  setTag: (tag: ConsumeTag | null) => void;
  retrySort: () => void;
  isRetrying: boolean;
}
