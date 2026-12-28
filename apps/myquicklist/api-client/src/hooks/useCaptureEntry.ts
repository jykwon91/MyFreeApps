import { useCallback, useRef } from "react";
import { useCaptureEntryMutation } from "../store/entriesApi";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";

/**
 * Saves a note; resolves false when it couldn't (the caller says so, in a
 * toast). A failed save keeps its client_id (and capture time), so saving
 * again sends the same capture: if the first request did reach the server,
 * the retry gets that entry back instead of a duplicate. Changing the words
 * first makes it a new capture.
 *
 * `newClientId` makes a capture's id: the browser's `crypto.randomUUID`, or
 * expo-crypto's on the phone, where Hermes has no `crypto`.
 */
export function useCaptureEntry(newClientId: () => string): { save: (text: string) => Promise<boolean>; isSaving: boolean } {
  const [capture, { isLoading }] = useCaptureEntryMutation();
  const unsaved = useRef<EntryCreateRequest | null>(null);

  const save = useCallback(
    async (raw: string): Promise<boolean> => {
      const text = raw.trim();
      if (text === "") return false;
      if (unsaved.current?.text !== text) {
        unsaved.current = { text, client_id: newClientId(), captured_at: new Date().toISOString() };
      }
      try {
        await capture(unsaved.current).unwrap();
        unsaved.current = null;
        return true;
      } catch {
        return false;
      }
    },
    [capture, newClientId],
  );

  return { save, isSaving: isLoading };
}
