import { useToast } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useDeleteEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import { clientIdOfUnsaved } from "@myquicklist/api-client/utils/unsavedId";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useOutbox } from "../features/outbox/useOutbox";
import type { DeferredDelete } from "../types/DeferredDelete";
import { errorHaptic } from "../utils/haptics";
import { isForeground } from "../utils/isForeground";

const NONE: ReadonlySet<string> = new Set();

function without(ids: ReadonlySet<string>, entryId: string): ReadonlySet<string> {
  const next = new Set(ids);
  next.delete(entryId);
  return next;
}

/**
 * Delete with Undo instead of a confirm, one at a time for the whole app.
 * The note hides at once and a "Deleted." toast offers Undo. The DELETE goes
 * when that toast goes without Undo being pressed: it timed out (never, with a
 * screen reader on, until the person closes it), was closed, or another toast
 * replaced it, such as the next delete's. It also goes when the app is
 * backgrounded, before signing out, or when the signed-in screens close. If
 * the server refuses, the note comes back with a toast.
 *
 * A note still on the phone is held back from sending while its Undo shows,
 * and then only leaves the phone; if it got through just before (it was on
 * its way when Delete was pressed), its server copy is deleted instead.
 */
export function useDeferredDeleteState(): DeferredDelete {
  const [deleteEntry] = useDeleteEntryMutation();
  const { hold, release, discard } = useOutbox();
  const { showToast, dismissToast } = useToast();
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(NONE);
  const pendingId = useRef<string | null>(null);
  // Every DELETE sent and not yet answered, so flush can wait on one already on its way.
  const inFlight = useRef(new Set<Promise<void>>());

  const commit = useCallback((): Promise<void> => {
    const entryId = pendingId.current;
    if (entryId === null) return Promise.resolve();
    pendingId.current = null;
    dismissToast(ENTRY_COPY.deleted);
    const remove = async (): Promise<void> => {
      const clientId = clientIdOfUnsaved(entryId);
      const serverId = clientId === null ? entryId : await discard(clientId);
      if (serverId !== null) await deleteEntry(serverId).unwrap();
    };
    const request = remove()
      .then(() => setHiddenIds((ids) => without(ids, entryId)))
      .catch(() => {
        setHiddenIds((ids) => without(ids, entryId));
        errorHaptic();
        showToast(ENTRY_COPY.deleteFailed, "error");
      })
      .finally(() => inFlight.current.delete(request));
    inFlight.current.add(request);
    return request;
  }, [deleteEntry, discard, dismissToast, showToast]);

  // Sends a waiting delete, and waits for every one already sent: sign-out must not end the session under one.
  const flush = useCallback(async (): Promise<void> => {
    await commit();
    await Promise.all([...inFlight.current]);
  }, [commit]);

  const undo = useCallback((): void => {
    const entryId = pendingId.current;
    if (entryId === null) return;
    pendingId.current = null;
    const clientId = clientIdOfUnsaved(entryId);
    if (clientId !== null) release(clientId);
    setHiddenIds((ids) => without(ids, entryId));
  }, [release]);

  const requestDelete = useCallback(
    (entryId: string): void => {
      if (pendingId.current === entryId) return;
      void commit();
      const clientId = clientIdOfUnsaved(entryId);
      if (clientId !== null) hold(clientId);
      pendingId.current = entryId;
      setHiddenIds((ids) => new Set([...ids, entryId]));
      showToast(ENTRY_COPY.deleted, "success", {
        label: ENTRY_COPY.undo,
        onPress: undo,
        onDismiss: () => void commit(),
        accessibilityHint: ENTRY_COPY.undoDeleteHint,
      });
    },
    [commit, hold, showToast, undo],
  );

  // Subscribed once, so a new `commit` never sends a delete early; it always calls the latest one.
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);
  useEffect(() => {
    const latest = commitRef;
    const subscription = AppState.addEventListener("change", (state) => {
      if (!isForeground(state)) void latest.current();
    });
    return () => {
      subscription.remove();
      void latest.current();
    };
  }, []);

  return useMemo(() => ({ hiddenIds, requestDelete, flush }), [hiddenIds, requestDelete, flush]);
}
