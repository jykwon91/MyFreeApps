import { useToast } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useRequestCategorizationMutation, useUpdateEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { useCallback, useMemo, useState } from "react";
import type { EntryActions } from "../types/EntryActions";
import { errorHaptic, lightHaptic, selectionHaptic } from "../utils/haptics";

const NONE: ReadonlySet<string> = new Set();

/**
 * A screen's note actions, shared by all its rows. Each shows at once and
 * goes back, with a toast and an error buzz, if the server refuses. A move
 * buzzes lightly and says where the note went.
 */
export function useEntryActions(listsById: ReadonlyMap<string, QuickList>): EntryActions {
  const [update] = useUpdateEntryMutation();
  const [requestCategorization] = useRequestCategorizationMutation();
  const { showToast } = useToast();
  const [retryingIds, setRetryingIds] = useState<ReadonlySet<string>>(NONE);

  const refused = useCallback(
    (message: string) => {
      errorHaptic();
      showToast(message, "error");
    },
    [showToast],
  );

  const move = useCallback(
    (entryId: string, listId: string) => {
      selectionHaptic();
      const name = listsById.get(listId)?.name ?? "";
      update({ id: entryId, changes: { list_id: listId } })
        .unwrap()
        .then(() => showToast(ENTRY_COPY.moved(name)))
        .catch(() => refused(ENTRY_COPY.moveFailed));
    },
    [listsById, update, showToast, refused],
  );
  const setDone = useCallback(
    (entryId: string, done: boolean) => {
      lightHaptic();
      update({ id: entryId, changes: { done } })
        .unwrap()
        .catch(() => refused(ENTRY_COPY.doneFailed));
    },
    [update, refused],
  );
  const setTag = useCallback(
    (entryId: string, tag: ConsumeTag | null) => {
      selectionHaptic();
      update({ id: entryId, changes: { consume_tag: tag } })
        .unwrap()
        .catch(() => refused(ENTRY_COPY.tagFailed));
    },
    [update, refused],
  );
  const retrySort = useCallback(
    (entryId: string) => {
      setRetryingIds((ids) => new Set([...ids, entryId]));
      requestCategorization(entryId)
        .unwrap()
        .catch(() => refused(ENTRY_COPY.retryFailed))
        .finally(() =>
          setRetryingIds((ids) => {
            const next = new Set(ids);
            next.delete(entryId);
            return next;
          }),
        );
    },
    [requestCategorization, refused],
  );

  return useMemo(() => ({ move, setDone, setTag, retrySort, retryingIds }), [move, setDone, setTag, retrySort, retryingIds]);
}
