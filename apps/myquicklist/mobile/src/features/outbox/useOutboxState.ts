import { reportClientError, watchNetwork } from "@platform/mobile";
import { ENQUEUE_RESULT, ENTRY_OUTBOX_KIND, OUTBOX_LIMIT, OUTBOX_SYNCING_WAIT_MS } from "@myquicklist/api-client/constants/outbox";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EnqueueResult } from "@myquicklist/api-client/types/outbox/enqueue-result";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { outboxAccountKey } from "@myquicklist/api-client/utils/outboxAccountKey";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { createOutboxDrainer } from "@platform/core/outbox/createOutboxDrainer";
import type { OutboxDrainer } from "@platform/core/types/outbox/outbox-drainer";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStatus } from "@platform/core/types/outbox/outbox-status";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { backoffDelay } from "@platform/core/utils/backoffDelay";
import { createMutex } from "@platform/core/utils/createMutex";
import { outboxWaitMs } from "@platform/core/utils/outboxWaitMs";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useDispatch } from "react-redux";
import { SHARED_INBOX_ERROR } from "../../constants/sharedInbox";
import { session } from "../../lib/session";
import type { AppDispatch } from "../../lib/store";
import type { Outbox } from "../../types/Outbox";
import { errorName } from "../../utils/errorName";
import { isForeground } from "../../utils/isForeground";
import { outboxAccount, signedInAccount } from "../../utils/outboxAccount";
import { clearSharedInbox, importSharedInbox } from "./importSharedInbox";
import { sendCaptureWith } from "./sendCapture";
import { openSharedInbox } from "./sharedInbox";

const NO_ENTRIES: readonly OutboxRow[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

function without(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  next.delete(id);
  return next;
}

/**
 * The outbox behind OutboxProvider: opens the store, runs the one drainer, and sends on launch, on each save, on
 * coming back to the app and on the network coming back. Everything it reads and changes is the signed-in account's
 * alone, so a note is only ever sent as the account that wrote it. Storage that won't open is tried again, backing
 * off, on the next use; meanwhile enqueue rejects, so Save can send the note straight away instead.
 */
export function useOutboxState(openStore: () => Promise<OutboxStore>): Outbox {
  const dispatch = useDispatch<AppDispatch>();
  const [entries, setEntries] = useState<readonly OutboxRow[]>(NO_ENTRIES);
  const [isOnline, setIsOnline] = useState(true);
  const [isWaitingToSync, setIsWaitingToSync] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [heldIds, setHeldIds] = useState<ReadonlySet<string>>(NO_IDS);
  // Sends, deletes and sign-out's clear take turns, so a delete knows whether its note got through first.
  const [exclusive] = useState(createMutex);
  // Saves take turns among themselves only, for the cap: a save never waits for a send.
  const [saveLock] = useState(createMutex);
  // Files an import has left in the drop box (unknown version, unreadable), so later runs take the others first.
  const stuckSharedFiles = useRef(new Set<string>());
  // Each kind of file problem is reported once per launch: drains are frequent and the file stays.
  const reportedImportCodes = useRef(new Set<string>());
  // The first opener: a new function each render never restarts the outbox.
  const [opener] = useState(() => openStore);
  const opening = useRef<Promise<OutboxStore> | null>(null);
  const openFailures = useRef(0);
  const nextOpenAt = useRef(0);
  const lastOpenError = useRef<unknown>(null);
  const isMounted = useRef(true);
  const drainerRef = useRef<OutboxDrainer | null>(null);
  const isOnlineRef = useRef(true);
  const held = useRef(new Set<string>());
  // client_id to the server's id, for a note deleted on the phone just after it got through.
  const sentIds = useRef(new Map<string, string>());
  const sentListeners = useRef(new Set<(saved: Entry) => void>());
  const reads = useRef(0);
  const refreshRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Reads in a row that failed: retried backing off, and reported once per streak.
  const refreshFailures = useRef(0);
  const [isStoreUnavailable, setIsStoreUnavailable] = useState(false);

  // Reads the account's rows again; an answer overtaken by a later read is dropped. Throws if the store does.
  const refresh = useCallback(async (): Promise<void> => {
    const read = ++reads.current;
    const accountId = outboxAccount();
    const pending = opening.current;
    if (pending === null) return;
    // A store that won't open has been reported where it was opened.
    const store = await pending.catch(() => null);
    if (store === null) return;
    // Only notes: a row of a kind this build doesn't send (from a newer build) is neither shown nor counted.
    const next = accountId === null ? NO_ENTRIES : (await store.list(accountId)).filter((row) => row.kind === ENTRY_OUTBOX_KIND);
    if (read !== reads.current || !isMounted.current) return;
    const drainer = drainerRef.current;
    const sending = drainer?.sendingId() ?? null;
    const now = Date.now();
    const waiting = next.filter((entry) => entry.status === OUTBOX_STATUS.QUEUED && !held.current.has(entry.client_id));
    const isPaused = drainer?.isPaused() ?? false;
    // By what the sends came to, not what NetInfo says (a phone can be "online" with the server out of reach): every
    // waiting note has failed at least once and none has got through since, or each is waiting out a long backoff.
    const isFailing = waiting.every((entry) => entry.attempts > 0);
    const isBackingOff = sending === null && waiting.every((entry) => outboxWaitMs(entry.next_attempt_at, now) > OUTBOX_SYNCING_WAIT_MS);
    setEntries(next);
    setSendingId(sending);
    setIsWaitingToSync(waiting.length > 0 && (isPaused || isFailing || isBackingOff));
  }, []);

  // A failed read never fails what asked for it: it's reported (by kind only) and tried again shortly.
  const refreshSafely = useCallback((): void => {
    const attempt = (): void => {
      refresh().then(
        () => {
          refreshFailures.current = 0;
        },
        (error: unknown) => {
          refreshFailures.current += 1;
          if (refreshFailures.current === 1) {
            reportClientError({ description: "Couldn't read the notes waiting on this phone", code: errorName(error) });
          }
          if (refreshRetry.current !== null || !isMounted.current) return;
          refreshRetry.current = setTimeout(() => {
            refreshRetry.current = null;
            attempt();
          }, backoffDelay(refreshFailures.current, Math.random(), null));
        },
      );
    };
    attempt();
  }, [refresh]);

  const attach = useCallback(
    (store: OutboxStore): void => {
      if (drainerRef.current !== null || !isMounted.current) return;
      drainerRef.current = createOutboxDrainer({
        store,
        senders: { [ENTRY_OUTBOX_KIND]: sendCaptureWith(dispatch, Date.now) },
        exclusive,
        accountId: outboxAccount,
        isOnline: () => isOnlineRef.current,
        isHeld: (clientId) => held.current.has(clientId),
        now: Date.now,
        random: Math.random,
        onChange: refreshSafely,
        onStoreError: (error) => reportClientError({ description: "Couldn't read or update the notes waiting on this phone", code: errorName(error) }),
        onSent: (_row, saved) => {
          sentIds.current.set(saved.client_id, saved.id);
          for (const listener of sentListeners.current) listener(saved);
        },
      });
    },
    [dispatch, exclusive, refreshSafely],
  );

  // The store, opened once. One that wouldn't open is tried again on the next use, once its backoff is over.
  const ready = useCallback((): Promise<OutboxStore> => {
    if (opening.current !== null) return opening.current;
    if (Date.now() < nextOpenAt.current) return Promise.reject(lastOpenError.current);
    const attempt = opener().then(
      (store) => {
        openFailures.current = 0;
        if (isMounted.current) setIsStoreUnavailable(false);
        attach(store);
        return store;
      },
      (error: unknown) => {
        opening.current = null;
        openFailures.current += 1;
        if (isMounted.current) setIsStoreUnavailable(true);
        lastOpenError.current = error;
        nextOpenAt.current = Date.now() + backoffDelay(openFailures.current, Math.random(), null);
        if (openFailures.current === 1) reportClientError({ description: "Couldn't open the phone's store of unsynced notes", code: errorName(error) });
        throw error;
      },
    );
    opening.current = attempt;
    return attempt;
  }, [opener, attach]);

  // Takes the Share extension's notes into the outbox. It never fails a drain: a problem is reported by kind only.
  const importShared = useCallback(
    async (store: OutboxStore): Promise<void> => {
      const report = (code: string, error?: unknown): void => {
        if (reportedImportCodes.current.has(code)) return;
        reportedImportCodes.current.add(code);
        reportClientError({ description: "Couldn't import a note shared to this phone", code: error === undefined ? code : `${code}:${errorName(error)}` });
      };
      try {
        const imported = await importSharedInbox({
          storage: openSharedInbox(),
          store,
          saveLock,
          accountId: outboxAccount,
          newOwnerId: randomUUID,
          now: Date.now,
          stuck: stuckSharedFiles.current,
          report,
        });
        if (imported > 0) refreshSafely();
      } catch (error) {
        report(SHARED_INBOX_ERROR.IMPORT_FAILED, error);
      }
    },
    [saveLock, refreshSafely],
  );

  const drain = useCallback(
    (isReconnect = false): void => {
      ready().then(
        (store) => {
          // Again after a remount: the drainer stops with the screens, the store stays open.
          attach(store);
          refreshSafely();
          // Shared notes first, so this very drain sends them; back from the foreground, "Just captured" shows them.
          void importShared(store).then(() => drainerRef.current?.drain({ isReconnect }));
        },
        () => undefined,
      );
    },
    [ready, attach, refreshSafely, importShared],
  );

  useEffect(() => {
    isMounted.current = true;
    drain();
    const appState = AppState.addEventListener("change", (state) => {
      if (!isForeground(state)) return;
      // Back in the app is when a renewed sign-in is likeliest: a 401's stop gets another try.
      drainerRef.current?.resume();
      drain();
    });
    const stopWatching = watchNetwork((isConnected) => {
      const wasOnline = isOnlineRef.current;
      isOnlineRef.current = isConnected;
      setIsOnline(isConnected);
      if (isConnected && !wasOnline) drain(true);
    });
    const stopSession = session.subscribe(() => {
      if (outboxAccount() !== null) drainerRef.current?.resume();
      drain();
    });
    return () => {
      isMounted.current = false;
      drainerRef.current?.stop();
      drainerRef.current = null;
      if (refreshRetry.current !== null) clearTimeout(refreshRetry.current);
      refreshRetry.current = null;
      appState.remove();
      stopWatching();
      stopSession();
    };
  }, [drain]);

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
      else refreshSafely();
      return result;
    },
    [ready, saveLock, drain, refreshSafely],
  );

  const retry = useCallback(
    async (clientId: string): Promise<void> => {
      const store = await ready();
      drainerRef.current?.resume();
      // Not under the send lock: a refused note is never the one on its way.
      await store.update(clientId, { status: OUTBOX_STATUS.QUEUED, attempts: 0, next_attempt_at: 0 });
      drain();
    },
    [ready, drain],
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
      refreshSafely();
      if (wasWaiting) return null;
      return sentIds.current.get(clientId) ?? null;
    },
    [exclusive, ready, refreshSafely],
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
    refreshSafely();
  }, [exclusive, ready, refreshSafely]);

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
