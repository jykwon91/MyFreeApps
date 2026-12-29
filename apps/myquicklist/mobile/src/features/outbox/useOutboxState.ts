import { ENQUEUE_RESULT, OUTBOX_LIMIT, OUTBOX_STATE } from "@myquicklist/api-client/constants/outbox";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EnqueueResult } from "@myquicklist/api-client/types/outbox/enqueue-result";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { OutboxState } from "@myquicklist/api-client/types/outbox/outbox-state";
import type { OutboxStore } from "@myquicklist/api-client/types/outbox/outbox-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useDispatch } from "react-redux";
import { session } from "../../lib/session";
import type { AppDispatch } from "../../lib/store";
import type { Outbox } from "../../types/Outbox";
import type { OutboxDrainer } from "../../types/OutboxDrainer";
import { createMutex } from "../../utils/createMutex";
import { isForeground } from "../../utils/isForeground";
import { signedInAccount } from "../../utils/signedInAccount";
import { createOutboxDrainer } from "./drainOutbox";
import { sendCaptureWith } from "./sendCapture";
import { watchNetwork } from "./watchNetwork";

const NO_ENTRIES: readonly OutboxEntry[] = [];

/**
 * The outbox behind OutboxProvider: opens the store, runs the one drainer, and sends on launch, on each save, on
 * coming back to the app and on the network coming back. Everything it reads and changes is the signed-in account's
 * alone, so a note is only ever sent as the account that wrote it.
 */
export function useOutboxState(openStore: () => Promise<OutboxStore>): Outbox {
  const dispatch = useDispatch<AppDispatch>();
  const [entries, setEntries] = useState<readonly OutboxEntry[]>(NO_ENTRIES);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  // Sends, deletes and sign-out's clear take turns, so a delete knows whether its note got through first.
  const [exclusive] = useState(createMutex);
  // Saves take turns among themselves only, for the cap: a save never waits for a send.
  const [saveLock] = useState(createMutex);
  const storeRef = useRef<Promise<OutboxStore> | null>(null);
  const drainerRef = useRef<OutboxDrainer | null>(null);
  const isOnlineRef = useRef(true);
  const held = useRef(new Set<string>());
  // client_id to the server's id, for a note deleted on the phone just after it got through.
  const sentIds = useRef(new Map<string, string>());
  const sentListeners = useRef(new Set<(saved: Entry) => void>());
  const reads = useRef(0);

  const ready = useCallback((): Promise<OutboxStore> => {
    storeRef.current ??= openStore();
    return storeRef.current;
  }, [openStore]);

  // Reads the account's rows again; an answer overtaken by a later read is dropped.
  const refresh = useCallback(async (): Promise<void> => {
    const read = ++reads.current;
    const accountId = session.currentAccount();
    const store = await ready();
    const next = accountId === null ? NO_ENTRIES : await store.list(accountId);
    if (read !== reads.current) return;
    setEntries(next);
    const drainer = drainerRef.current;
    setIsSyncing(drainer?.isDraining() ?? false);
    setSendingId(drainer?.sendingId() ?? null);
  }, [ready]);

  const drain = useCallback((): void => {
    void drainerRef.current?.drain();
  }, []);

  useEffect(() => {
    let isOpen = true;
    void ready().then((store) => {
      if (!isOpen) return;
      drainerRef.current = createOutboxDrainer({
        store,
        send: sendCaptureWith(dispatch, Date.now),
        exclusive,
        accountId: session.currentAccount,
        isOnline: () => isOnlineRef.current,
        isHeld: (clientId) => held.current.has(clientId),
        now: Date.now,
        random: Math.random,
        onChange: () => void refresh(),
        onSent: (saved) => {
          sentIds.current.set(saved.client_id, saved.id);
          for (const listener of sentListeners.current) listener(saved);
        },
      });
      void refresh();
      drain();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (isForeground(state)) drain();
    });
    const stopWatching = watchNetwork((isConnected) => {
      const wasOnline = isOnlineRef.current;
      isOnlineRef.current = isConnected;
      setIsOnline(isConnected);
      if (isConnected && !wasOnline) void drainerRef.current?.drain({ isReconnect: true });
    });
    const stopSession = session.subscribe(() => {
      if (session.currentAccount() !== null) drainerRef.current?.resume();
      void refresh();
      drain();
    });
    return () => {
      isOpen = false;
      drainerRef.current?.stop();
      drainerRef.current = null;
      appState.remove();
      stopWatching();
      stopSession();
    };
  }, [dispatch, exclusive, ready, refresh, drain]);

  const enqueue = useCallback(
    async (text: string, clientId: string, capturedAt: string): Promise<EnqueueResult> => {
      const accountId = signedInAccount();
      const store = await ready();
      const result = await saveLock(async (): Promise<EnqueueResult> => {
        if ((await store.count(accountId)) >= OUTBOX_LIMIT) return ENQUEUE_RESULT.FULL;
        const entry = { client_id: clientId, account_id: accountId, text, captured_at: capturedAt, attempts: 0, next_at: 0, state: OUTBOX_STATE.QUEUED };
        await store.add(entry);
        return ENQUEUE_RESULT.QUEUED;
      });
      if (result === ENQUEUE_RESULT.QUEUED) drain();
      await refresh();
      return result;
    },
    [saveLock, ready, refresh, drain],
  );

  const retry = useCallback(
    async (clientId: string): Promise<void> => {
      const store = await ready();
      drainerRef.current?.resume();
      // Not under the send lock: a refused note is never the one on its way.
      await store.update(clientId, { state: OUTBOX_STATE.QUEUED, attempts: 0, next_at: 0 });
      await refresh();
      drain();
    },
    [ready, refresh, drain],
  );

  const hold = useCallback((clientId: string): void => {
    held.current.add(clientId);
  }, []);

  const release = useCallback(
    (clientId: string): void => {
      held.current.delete(clientId);
      drain();
    },
    [drain],
  );

  const discard = useCallback(
    async (clientId: string): Promise<string | null> => {
      const store = await ready();
      const wasWaiting = await exclusive(() => store.remove(clientId));
      held.current.delete(clientId);
      await refresh();
      if (wasWaiting) return null;
      return sentIds.current.get(clientId) ?? null;
    },
    [exclusive, ready, refresh],
  );

  const clearAccount = useCallback(async (): Promise<void> => {
    const accountId = session.currentAccount();
    if (accountId === null) return;
    const store = await ready();
    await exclusive(() => store.clearAccount(accountId));
    await refresh();
  }, [exclusive, ready, refresh]);

  const subscribeSent = useCallback((listener: (saved: Entry) => void): (() => void) => {
    sentListeners.current.add(listener);
    return () => {
      sentListeners.current.delete(listener);
    };
  }, []);

  const waitingStates = useMemo(() => {
    const states = new Map<string, OutboxState>();
    for (const entry of entries) if (entry.client_id !== sendingId) states.set(entry.client_id, entry.state);
    return states;
  }, [entries, sendingId]);
  const queuedCount = useMemo(() => entries.filter((entry) => entry.state === OUTBOX_STATE.QUEUED).length, [entries]);

  return useMemo(
    () => ({
      entries,
      waitingStates,
      queuedCount,
      isOnline,
      isSyncing,
      isFull: entries.length >= OUTBOX_LIMIT,
      enqueue,
      retry,
      hold,
      release,
      discard,
      clearAccount,
      subscribeSent,
    }),
    [entries, waitingStates, queuedCount, isOnline, isSyncing, enqueue, retry, hold, release, discard, clearAccount, subscribeSent],
  );
}
