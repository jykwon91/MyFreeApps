import { useCallback } from "react";
import { useToast } from "@platform/ui";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useDeleteEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import { useEntryFeedback } from "./useEntryFeedback";

/** Deletes a note, then says "Deleted." in a toast and the live region; a refusal is a toast. */
export function useDeleteEntry(): { remove: (entryId: string) => Promise<boolean>; isDeleting: boolean } {
  const [deleteEntry, { isLoading: isDeleting }] = useDeleteEntryMutation();
  const { showError, showSuccess } = useToast();
  const { announce } = useEntryFeedback();
  const remove = useCallback(
    async (entryId: string): Promise<boolean> => {
      try {
        await deleteEntry(entryId).unwrap();
        showSuccess(ENTRY_COPY.deleted);
        announce(ENTRY_COPY.deleted);
        return true;
      } catch {
        showError(ENTRY_COPY.deleteFailed);
        return false;
      }
    },
    [deleteEntry, showError, showSuccess, announce],
  );
  return { remove, isDeleting };
}
