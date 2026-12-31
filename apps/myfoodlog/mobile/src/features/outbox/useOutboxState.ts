import { ENQUEUE_RESULT, OUTBOX_LIMIT, OUTBOX_SYNCING_WAIT_MS } from "@myfoodlog/api-client/constants/outbox";
import type { EnqueueResult } from "@myfoodlog/api-client/types/outbox/enqueue-result";
import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import { createFoodLogSenders } from "@myfoodlog/api-client/utils/foodLogSenders";
import { planVisitRows, withDependency } from "@myfoodlog/api-client/utils/visitOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { createOutboxDrainer } from "@platform/core/outbox/createOutboxDrainer";
import type { OutboxDrainer } from "@platform/core/types/outbox/outbox-drainer";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { backoffDelay } from "@platform/core/utils/backoffDelay";
import { createMutex } from "@platform/core/utils/createMutex";
import { outboxAccountKey } from "@platform/core/utils/outboxAccountKey";
import { outboxWaitMs } from "@platform/core/utils/outboxWaitMs";
import { errorName, isForeground, reportClientError, watchNetwork } from "@platform/mobile";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useDispatch } from "react-redux";
import { session } from "../../lib/session";
import type { AppDispatch } from "../../lib/store";
import type { Outbox } from "../../types/Outbox";
import { foodLogRows } from "../../utils/foodLogRows";
import { outboxAccount, signedInAccount } from "../../utils/outboxAccount";
import { sendableRows } from "../../utils/sendableRows";
import { photoFormFor, releasePhotosOf } from "../../utils/photoFiles";

const NO_ROWS: readonly OutboxRow[] = [];

/**
 * The outbox behind OutboxProvider: opens the store, runs the one drainer, and sends on launch, on each save, on coming
 * back to the app and on the network coming back. Everything it reads and changes is the signed-in account's alone,
 * so a visit is only ever sent as the account that wrote it. Storage that won't open is tried again, backing off, on
 * the next use; meanwhile enqueue rejects and the screen says so.
 */
export function useOutboxState(openStore: () => Promise<OutboxStore>): Outbox {
  const dispatch = useDispatch<AppDispatch>();
  const [rows, setRows] = useState<readonly OutboxRow[]>(NO_ROWS);
  const [isOnline, setIsOnline] = useState(true);
  const [isWaitingToSync, setIsWaitingToSync] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [isStoreUnavailable, setIsStoreUnavailable] = useState(false);
  // Sends, deletes and sign-out's clear take turns, so a delete knows whether its row got through first.
  const [exclusive] = useState(createMutex);
  // Saves take turns among themselves only, for the cap: a save never waits for a send.
  const [saveLock] = useState(createMutex);
  // The first opener: a new function each render never restarts the outbox.
  const [opener] = useState(() => openStore);
  const opening = useRef<Promise<OutboxStore> | null>(null);
  const openFailures = useRef(0);
  const nextOpenAt = useRef(0);
  const lastOpenError = useRef<unknown>(null);
  const isMounted = useRef(true);
  const drainerRef = useRef<OutboxDrainer | null>(null);
  const isOnlineRef = useRef(true);
  const reads = useRef(0);
  const refreshRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshFailures = useRef(0);

  // Reads the account's rows again; an answer overtaken by a later read is dropped. Throws if the store does.
  const refresh = useCallback(async (): Promise<void> => {
    const read = ++reads.current;
    const accountId = outboxAccount();
    const pending = opening.current;
    if (pending === null) return;
    // A store that won't open has been reported where it was opened.
    const store = await pending.catch(() => null);
    if (store === null) return;
    const next = accountId === null ? NO_ROWS : foodLogRows(await store.list(accountId));
    if (read !== reads.current || !isMounted.current) return;
    const drainer = drainerRef.current;
    const sending = drainer?.sendingId() ?? null;
    const now = Date.now();
    const waiting = sendableRows(next);
    const isPaused = drainer?.isPaused() ?? false;
    // By what the sends came to, not what NetInfo says (a phone can be "online" with the server out of reach): every
    // waiting row has failed at least once and none has got through since, or each is waiting out a long backoff.
    const isFailing = waiting.every((row) => row.attempts > 0);
    const isBackingOff = sending === null && waiting.every((row) => outboxWaitMs(row.next_attempt_at, now) > OUTBOX_SYNCING_WAIT_MS);
    setRows(next);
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
          if (refreshFailures.current === 1) reportClientError({ description: "Couldn't read the visits waiting on this phone", code: errorName(error) });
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
        senders: createFoodLogSenders({ dispatch, now: Date.now, photoForm: photoFormFor }),
        exclusive,
        accountId: outboxAccount,
        isOnline: () => isOnlineRef.current,
        isHeld: () => false,
        now: Date.now,
        random: Math.random,
        onChange: refreshSafely,
        onStoreError: (error) => reportClientError({ description: "Couldn't read or update the visits waiting on this phone", code: errorName(error) }),
        // Its photo is on the server: the copy on the phone has done its job.
        onSent: (row) => releasePhotosOf([row]),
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
        if (openFailures.current === 1) reportClientError({ description: "Couldn't open the phone's store of unsynced visits", code: errorName(error) });
        throw error;
      },
    );
    opening.current = attempt;
    return attempt;
  }, [opener, attach]);

  const drain = useCallback(
    (isReconnect = false): void => {
      ready().then(
        (store) => {
          // Again after a remount: the drainer stops with the screens, the store stays open.
          attach(store);
          refreshSafely();
          void drainerRef.current?.drain({ isReconnect });
        },
        () => undefined,
      );
    },
    [ready, attach, refreshSafely],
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

  const enqueueVisit = useCallback(
    async (submission: VisitSubmission): Promise<EnqueueResult> => {
      const accountId = signedInAccount();
      const store = await ready();
      const result = await saveLock(async (): Promise<EnqueueResult> => {
        const planned = planVisitRows({ ...submission, account: accountId });
        if ((await store.count(accountId)) + planned.length > OUTBOX_LIMIT) return ENQUEUE_RESULT.FULL;
        const ids = new Map<string, number>();
        try {
          for (const row of planned) ids.set(row.row.client_id, await store.add(withDependency(row, ids)));
        } catch (error) {
          // A visit without its dishes, or a photo without its visit, would be sent as if it were whole.
          await exclusive(async () => {
            for (const clientId of ids.keys()) await store.remove(clientId);
          }).catch(() => undefined);
          throw error;
        }
        return ENQUEUE_RESULT.QUEUED;
      });
      // Stored: from here nothing fails the save, or Save would put the form back and make a second visit.
      if (result === ENQUEUE_RESULT.QUEUED) drain();
      else refreshSafely();
      return result;
    },
    [ready, saveLock, exclusive, drain, refreshSafely],
  );

  const retry = useCallback(
    async (clientIds: readonly string[]): Promise<void> => {
      const store = await ready();
      drainerRef.current?.resume();
      // Not under the send lock: a refused row is never the one on its way.
      for (const clientId of clientIds) await store.update(clientId, { status: OUTBOX_STATUS.QUEUED, attempts: 0, next_attempt_at: 0 });
      drain();
    },
    [ready, drain],
  );

  const discard = useCallback(
    async (clientIds: readonly string[]): Promise<void> => {
      const store = await ready();
      const accountId = signedInAccount();
      const removed = await exclusive(async (): Promise<OutboxRow[]> => {
        const doomed = (await store.list(accountId)).filter((row) => clientIds.includes(row.client_id));
        for (const row of doomed) await store.remove(row.client_id);
        return doomed;
      });
      releasePhotosOf(removed);
      refreshSafely();
    },
    [exclusive, ready, refreshSafely],
  );

  const clearAccount = useCallback(
    async (accountEmail?: string): Promise<void> => {
      const accountId = accountEmail === undefined ? outboxAccount() : outboxAccountKey(accountEmail);
      if (accountId === null) return;
      const store = await ready();
      const removed = await exclusive(async (): Promise<OutboxRow[]> => {
        const all = await store.list(accountId);
        await store.clearAccount(accountId);
        return all;
      });
      releasePhotosOf(removed);
      refreshSafely();
    },
    [exclusive, ready, refreshSafely],
  );

  return useMemo(
    () => ({
      rows,
      sendingId,
      isOnline,
      isWaitingToSync,
      isStoreUnavailable,
      isFull: rows.length >= OUTBOX_LIMIT,
      enqueueVisit,
      retry,
      discard,
      clearAccount,
    }),
    [rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, enqueueVisit, retry, discard, clearAccount],
  );
}
