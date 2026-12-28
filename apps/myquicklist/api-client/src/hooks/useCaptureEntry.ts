import { useCallback, useRef } from "react";
import { useCaptureEntryMutation } from "../store/entriesApi";
import type { Entry } from "../types/entry/entry";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";

/**
 * Saves a note; resolves the saved entry, or null when it couldn't (the
 * caller says so). Several saves may be on their way at once, each its own
 * capture. A failed save keeps its client_id (and capture time) under its
 * words, so saving the same words again sends the same capture: if the first
 * request did reach the server, the retry gets that entry back instead of a
 * duplicate. Changed words make a new capture.
 *
 * `newClientId` makes a capture's id: the browser's `crypto.randomUUID`, or
 * expo-crypto's on the phone, where Hermes has no `crypto`.
 */
export function useCaptureEntry(newClientId: () => string): { save: (text: string) => Promise<Entry | null>; isSaving: boolean } {
  const [capture, { isLoading }] = useCaptureEntryMutation();
  const failed = useRef(new Map<string, EntryCreateRequest>());

  const save = useCallback(
    async (raw: string): Promise<Entry | null> => {
      const text = raw.trim();
      if (text === "") return null;
      const request = failed.current.get(text) ?? { text, client_id: newClientId(), captured_at: new Date().toISOString() };
      failed.current.delete(text);
      try {
        return await capture(request).unwrap();
      } catch {
        failed.current.set(text, request);
        return null;
      }
    },
    [capture, newClientId],
  );

  return { save, isSaving: isLoading };
}
