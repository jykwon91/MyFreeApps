import { useToast } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useRequestCategorizationMutation, useUpdateEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { useCallback } from "react";
import type { EntryRowActions } from "../types/EntryRowActions";
import { errorHaptic, lightHaptic, selectionHaptic } from "../utils/haptics";

/**
 * One note's actions on the phone. Each shows at once and goes back, with a
 * toast and an error buzz, if the server refuses. A move buzzes lightly and
 * says where the note went.
 */
export function useEntryRowActions(entryId: string, listsById: ReadonlyMap<string, QuickList>): EntryRowActions {
  const [update] = useUpdateEntryMutation();
  const [requestCategorization, { isLoading: isRetrying }] = useRequestCategorizationMutation();
  const { showToast } = useToast();

  const refused = useCallback(
    (message: string) => {
      errorHaptic();
      showToast(message, "error");
    },
    [showToast],
  );

  const move = useCallback(
    (listId: string) => {
      selectionHaptic();
      const name = listsById.get(listId)?.name ?? "";
      update({ id: entryId, changes: { list_id: listId } })
        .unwrap()
        .then(() => showToast(ENTRY_COPY.moved(name)))
        .catch(() => refused(ENTRY_COPY.moveFailed));
    },
    [entryId, listsById, update, showToast, refused],
  );
  const setDone = useCallback(
    (done: boolean) => {
      lightHaptic();
      update({ id: entryId, changes: { done } })
        .unwrap()
        .catch(() => refused(ENTRY_COPY.doneFailed));
    },
    [entryId, update, refused],
  );
  const setTag = useCallback(
    (tag: ConsumeTag | null) => {
      selectionHaptic();
      update({ id: entryId, changes: { consume_tag: tag } })
        .unwrap()
        .catch(() => refused(ENTRY_COPY.tagFailed));
    },
    [entryId, update, refused],
  );
  const retrySort = useCallback(() => {
    requestCategorization(entryId)
      .unwrap()
      .catch(() => refused(ENTRY_COPY.retryFailed));
  }, [entryId, requestCategorization, refused]);

  return { move, setDone, setTag, retrySort, isRetrying };
}
