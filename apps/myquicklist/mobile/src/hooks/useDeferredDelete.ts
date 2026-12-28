import { TOAST_DEFAULT_DURATION_MS, TOAST_SCREEN_READER_DURATION_MS, useScreenReaderEnabled, useToast } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useDeleteEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { APP_STATE } from "../constants/appState";
import { errorHaptic } from "../utils/haptics";

const NONE: ReadonlySet<string> = new Set();

interface PendingDelete {
  entryId: string;
  timer: ReturnType<typeof setTimeout>;
}

function without(ids: ReadonlySet<string>, entryId: string): ReadonlySet<string> {
  const next = new Set(ids);
  next.delete(entryId);
  return next;
}

/**
 * Delete with Undo instead of a confirm. The row hides at once and a
 * "Deleted." toast offers Undo; the DELETE goes out when the toast's time is
 * up (15 s with a screen reader on), when the app goes to the background, when
 * the screen goes away, or when another note is deleted. If the server refuses,
 * the row comes back with a toast.
 */
export function useDeferredDelete(): { hiddenIds: ReadonlySet<string>; requestDelete: (entryId: string) => void } {
  const [deleteEntry] = useDeleteEntryMutation();
  const { showToast, dismissToast } = useToast();
  const screenReaderOn = useScreenReaderEnabled() === true;
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(NONE);
  const pending = useRef<PendingDelete | null>(null);

  const commit = useCallback((): void => {
    const current = pending.current;
    if (current === null) return;
    clearTimeout(current.timer);
    pending.current = null;
    dismissToast(ENTRY_COPY.deleted);
    deleteEntry(current.entryId)
      .unwrap()
      .then(() => setHiddenIds((ids) => without(ids, current.entryId)))
      .catch(() => {
        setHiddenIds((ids) => without(ids, current.entryId));
        errorHaptic();
        showToast(ENTRY_COPY.deleteFailed, "error");
      });
  }, [deleteEntry, dismissToast, showToast]);

  const undo = useCallback((): void => {
    const current = pending.current;
    if (current === null) return;
    clearTimeout(current.timer);
    pending.current = null;
    setHiddenIds((ids) => without(ids, current.entryId));
  }, []);

  const requestDelete = useCallback(
    (entryId: string): void => {
      commit();
      setHiddenIds((ids) => new Set([...ids, entryId]));
      const durationMs = screenReaderOn ? TOAST_SCREEN_READER_DURATION_MS : TOAST_DEFAULT_DURATION_MS;
      pending.current = { entryId, timer: setTimeout(commit, durationMs) };
      showToast(ENTRY_COPY.deleted, "success", { label: ENTRY_COPY.undo, onPress: undo, accessibilityHint: ENTRY_COPY.undoDeleteHint });
    },
    [commit, screenReaderOn, showToast, undo],
  );

  // Subscribed once, so a new `commit` never sends a delete early; it always calls the latest one.
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);
  useEffect(() => {
    const latest = commitRef;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== APP_STATE.ACTIVE) latest.current();
    });
    return () => {
      subscription.remove();
      latest.current();
    };
  }, []);

  return { hiddenIds, requestDelete };
}
