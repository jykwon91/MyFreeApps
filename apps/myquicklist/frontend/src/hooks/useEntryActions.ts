import { useCallback } from "react";
import { useToast } from "@platform/ui";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import {
  useDeleteEntryMutation,
  useRequestCategorizationMutation,
  useUpdateEntryMutation,
} from "@myquicklist/api-client/store/entriesApi";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";

interface EntryActions {
  move: (listId: string) => void;
  setDone: (done: boolean) => void;
  setTag: (tag: ConsumeTag | null) => void;
  remove: () => Promise<boolean>;
  retrySort: () => void;
  isDeleting: boolean;
  isRetrying: boolean;
}

/**
 * One note's actions. Moves, done and tags show at once and go back with a
 * toast if the server refuses; delete and "Try sorting again" wait for it.
 */
export function useEntryActions(entryId: string): EntryActions {
  const [update] = useUpdateEntryMutation();
  const [deleteEntry, { isLoading: isDeleting }] = useDeleteEntryMutation();
  const [requestCategorization, { isLoading: isRetrying }] = useRequestCategorizationMutation();
  const { showError } = useToast();

  const move = useCallback(
    (listId: string) => {
      update({ id: entryId, changes: { list_id: listId } }).unwrap().catch(() => showError(ENTRY_COPY.moveFailed));
    },
    [entryId, update, showError],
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
  const remove = useCallback(async (): Promise<boolean> => {
    try {
      await deleteEntry(entryId).unwrap();
      return true;
    } catch {
      showError(ENTRY_COPY.deleteFailed);
      return false;
    }
  }, [entryId, deleteEntry, showError]);
  const retrySort = useCallback(() => {
    requestCategorization(entryId).unwrap().catch(() => showError(ENTRY_COPY.retryFailed));
  }, [entryId, requestCategorization, showError]);

  return { move, setDone, setTag, remove, retrySort, isDeleting, isRetrying };
}
