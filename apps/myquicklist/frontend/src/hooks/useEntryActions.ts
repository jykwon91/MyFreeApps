import { useCallback } from "react";
import { useToast } from "@platform/ui";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useRequestCategorizationMutation, useUpdateEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import type { EntryActions } from "@/types/entry-actions";
import { useEntryFeedback } from "./useEntryFeedback";

/**
 * One note's actions. Moves, done and tags show at once and go back with a
 * toast if the server refuses. A move is announced ("Moved to Groceries."),
 * and one that takes the note off this listing (`removesOnMove`) also shows a
 * toast and puts focus on the next row's same control.
 */
export function useEntryActions(
  entryId: string,
  listsById: ReadonlyMap<string, QuickList>,
  removesOnMove: boolean,
): EntryActions {
  const [update] = useUpdateEntryMutation();
  const [requestCategorization, { isLoading: isRetrying }] = useRequestCategorizationMutation();
  const { showError, showSuccess } = useToast();
  const { announce, watchForRemoval } = useEntryFeedback();

  const move = useCallback(
    (listId: string, from: HTMLElement | null) => {
      const moved = ENTRY_COPY.moved(listsById.get(listId)?.name ?? "");
      if (removesOnMove) watchForRemoval(from);
      update({ id: entryId, changes: { list_id: listId } })
        .unwrap()
        .then(() => {
          announce(moved);
          if (removesOnMove) showSuccess(moved);
        })
        .catch(() => showError(ENTRY_COPY.moveFailed));
    },
    [entryId, update, listsById, removesOnMove, watchForRemoval, announce, showSuccess, showError],
  );
  const setDone = useCallback(
    (done: boolean) => {
      update({ id: entryId, changes: { done } }).unwrap().catch(() => showError(ENTRY_COPY.doneFailed));
    },
    [entryId, update, showError],
  );
  const setTag = useCallback(
    (tag: ConsumeTag | null) => {
      update({ id: entryId, changes: { consume_tag: tag } }).unwrap().catch(() => showError(ENTRY_COPY.tagFailed));
    },
    [entryId, update, showError],
  );
  const retrySort = useCallback(() => {
    requestCategorization(entryId).unwrap().catch(() => showError(ENTRY_COPY.retryFailed));
  }, [entryId, requestCategorization, showError]);

  return { move, setDone, setTag, retrySort, isRetrying };
}
