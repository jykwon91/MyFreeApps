import { errorName, reportClientError, useOutboxEngine } from "@platform/mobile";
import { ENQUEUE_RESULT, ENTRY_OUTBOX_KIND, OUTBOX_LIMIT, OUTBOX_SYNCING_WAIT_MS } from "@myquicklist/api-client/constants/outbox";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EnqueueResult } from "@myquicklist/api-client/types/outbox/enqueue-result";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { outboxAccountKey } from "@platform/core/utils/outboxAccountKey";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxStatus } from "@platform/core/types/outbox/outbox-status";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { randomUUID } from "expo-crypto";
import { useCallback, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { SHARED_INBOX_ERROR } from "../../constants/sharedInbox";
import { session } from "../../lib/session";
import type { AppDispatch } from "../../lib/store";
import type { Outbox } from "../../types/Outbox";
import { outboxAccount, signedInAccount } from "../../utils/outboxAccount";
import { clearSharedInbox, importSharedInbox } from "./importSharedInbox";
import { sendCaptureWith } from "./sendCapture";
import { openSharedInbox } from "./sharedInbox";

const NO_IDS: ReadonlySet<string> = new Set();

function without(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  next.delete(id);
  return next;
}

/**
 * The outbox behind OutboxProvider: the shared engine (opens the store, runs the one drainer, sends on launch, on each
 * save, on coming back to the app and on the network coming back) plus what QuickList does with it: save a note,
 * retry or delete it, hold it while its delete can be undone. Everything it reads and changes is the signed-in
 * account's alone, so a note is only ever sent as the account that wrote it. Storage that won't open is tried again,
 * backing off, on the next use; meanwhile enqueue rejects, so Save can send the note straight away instead.
 */
export function useOutboxState(openStore: () => Promise<OutboxStore>): Outbox {
  const dispatch = useDispatch<AppDispatch>();
  const [heldIds, setHeldIds] = useState<ReadonlySet<string>>(NO_IDS);
  const held = useRef(new Set<string>());
  // client_id to the server's id, for a note deleted on the phone just after it got through.
  const sentIds = useRef(new Map<string, string>());
  const sentListeners = useRef(new Set<(saved: Entry) => void>());
  // Files an import has left in the drop box (unknown version, unreadable), so later runs take the others first.
  const stuckSharedFiles = useRef(new Set<string>());
  // Each kind of file problem is reported once per launch: drains are frequent and the file stays.
  const reportedImportCodes = useRef(new Set<string>());

  // Takes the Share extension's notes into the outbox. It never fails a drain: a problem is reported by kind only.
  const importShared = async (store: OutboxStore): Promise<void> => {
    const report = (code: string, error?: unknown): void => {
      if (reportedImportCodes.current.has(code)) return;
      reportedImportCodes.current.add(code);
      reportClientError({ description: "Couldn't import a note shared to this phone", code: error === undefined ? code : `${code}:${errorName(error)}` });
    };
    try {
      await importSharedInbox({
        storage: openSharedInbox(),
        store,
        saveLock,
        accountId: outboxAccount,
        newOwnerId: randomUUID,
        now: Date.now,
        stuck: stuckSharedFiles.current,
        report,
      });
    } catch (error) {
      report(SHARED_INBOX_ERROR.IMPORT_FAILED, error);
    }
  };

  const { rows: entries, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, ready, exclusive, saveLock, drain, refresh, resume } = useOutboxEngine<Entry>({
    openStore,
    senders: { [ENTRY_OUTBOX_KIND]: sendCaptureWith(dispatch, Date.now) },
    accountId: outboxAccount,
    subscribeSession: session.subscribe,
    keepRow: (row) => row.kind === ENTRY_OUTBOX_KIND,
    sendable: (rows) => rows.filter((entry) => entry.status === OUTBOX_STATUS.QUEUED && !held.current.has(entry.client_id)),
    isHeld: (clientId) => held.current.has(clientId),
    onSent: (_row, saved) => {
      sentIds.current.set(saved.client_id, saved.id);
      for (const listener of sentListeners.current) listener(saved);
    },
    beforeDrain: importShared,
    syncingWaitMs: OUTBOX_SYNCING_WAIT_MS,
    noun: "notes",
  });

  const enqueue = useCallback(
    async (text: string, clientId: string, capturedAt: string): Promise<EnqueueResult> => {
      const accountId = signedInAccount();
      const store = await ready();
      const result = await saveLock(async (): Promise<EnqueueResult> => {
        if ((await store.count(accountId)) >= OUTBOX_LIMIT) return ENQUEUE_RESULT.FULL;
        await store.add(newEntryRow(accountId, clientId, text, capturedAt));
        return ENQUEUE_RESULT.QUEUED;
      });
      // Stored: from here nothing fails the save, or Save would put the words back and make a second note.
      if (result === ENQUEUE_RESULT.QUEUED) drain();
      else refresh();
      return result;
    },
    [ready, saveLock, drain, refresh],
  );

  const retry = useCallback(
    async (clientId: string): Promise<void> => {
      const store = await ready();
      resume();
      // Not under the send lock: a refused note is never the one on its way.
      await store.update(clientId, { status: OUTBOX_STATUS.QUEUED, attempts: 0, next_attempt_at: 0 });
      drain();
    },
    [ready, resume, drain],
  );

  const hold = useCallback((clientId: string): void => {
    held.current.add(clientId);
    setHeldIds((ids) => new Set([...ids, clientId]));
  }, []);

  const release = useCallback(
    (clientId: string): void => {
      held.current.delete(clientId);
      setHeldIds((ids) => without(ids, clientId));
      drain();
    },
    [drain],
  );

  const discard = useCallback(
    async (clientId: string): Promise<string | null> => {
      const store = await ready();
      const wasWaiting = await exclusive(() => store.remove(clientId));
      held.current.delete(clientId);
      setHeldIds((ids) => without(ids, clientId));
      refresh();
      if (wasWaiting) return null;
      return sentIds.current.get(clientId) ?? null;
    },
    [exclusive, ready, refresh],
  );

  const clearAccount = useCallback(async (accountEmail?: string): Promise<void> => {
    const accountId = accountEmail === undefined ? outboxAccount() : outboxAccountKey(accountEmail);
    // First, and whoever the account is: a shared note must not outlive the sign-out, even if the store is out of order.
    // A drop box that won't clear never keeps the account on the phone or the outbox from clearing: it's reported,
    // and the owner id (made per account) keeps the next account from taking what's left.
    await clearSharedInbox(openSharedInbox()).catch((error: unknown) =>
      reportClientError({ description: "Couldn't clear the notes shared to this phone", code: `${SHARED_INBOX_ERROR.CLEAR_FAILED}:${errorName(error)}` }),
    );
    if (accountId === null) return;
    const store = await ready();
    await exclusive(() => store.clearAccount(accountId));
    refresh();
  }, [exclusive, ready, refresh]);

  const subscribeSent = useCallback((listener: (saved: Entry) => void): (() => void) => {
    sentListeners.current.add(listener);
    return () => {
      sentListeners.current.delete(listener);
    };
  }, []);

  const waitingStates = useMemo(() => {
    const states = new Map<string, OutboxStatus>();
    for (const entry of entries) if (entry.client_id !== sendingId) states.set(entry.client_id, entry.status);
    return states;
  }, [entries, sendingId]);
  const queuedCount = useMemo(
    () => entries.filter((entry) => entry.status === OUTBOX_STATUS.QUEUED && !heldIds.has(entry.client_id)).length,
    [entries, heldIds],
  );

  return useMemo(
    () => ({
      entries,
      waitingStates,
      queuedCount,
      isOnline,
      isWaitingToSync,
      isStoreUnavailable,
      isFull: entries.length >= OUTBOX_LIMIT,
      enqueue,
      retry,
      hold,
      release,
      discard,
      clearAccount,
      subscribeSent,
    }),
    [entries, waitingStates, queuedCount, isOnline, isWaitingToSync, isStoreUnavailable, enqueue, retry, hold, release, discard, clearAccount, subscribeSent],
  );
}
