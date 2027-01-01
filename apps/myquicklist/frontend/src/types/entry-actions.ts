import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";

/** One note's actions (useEntryActions). */
export interface EntryActions {
  /** `from` is the control that asked, so focus can land nearby if the row leaves this listing. */
  move: (listId: string, from: HTMLElement | null) => void;
  setDone: (done: boolean) => void;
  setTag: (tag: ConsumeTag | null) => void;
  retrySort: () => void;
  isRetrying: boolean;
}
