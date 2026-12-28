import { useCallback, useRef } from "react";
import { useToast } from "@platform/ui";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { useCaptureEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";

/**
 * Saves a note. A failed save keeps its client_id (and capture time), so
 * pressing Save again sends the same capture: if the first request did reach
 * the server, the retry gets that entry back instead of a duplicate. Changing
 * the words first makes it a new capture.
 */
export function useCaptureEntry(): { save: (text: string) => Promise<boolean>; isSaving: boolean } {
  const [capture, { isLoading }] = useCaptureEntryMutation();
  const { showError } = useToast();
  const unsaved = useRef<EntryCreateRequest | null>(null);

  const save = useCallback(
    async (raw: string): Promise<boolean> => {
      const text = raw.trim();
      if (text === "") return false;
      if (unsaved.current?.text !== text) {
        unsaved.current = { text, client_id: crypto.randomUUID(), captured_at: new Date().toISOString() };
      }
      try {
        await capture(unsaved.current).unwrap();
        unsaved.current = null;
        return true;
      } catch {
        showError(CAPTURE_COPY.saveFailed);
        return false;
      }
    },
    [capture, showError],
  );

  return { save, isSaving: isLoading };
}
