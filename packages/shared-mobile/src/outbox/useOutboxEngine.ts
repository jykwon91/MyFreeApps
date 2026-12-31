import { createOutboxDrainer } from "@platform/core/outbox/createOutboxDrainer";
import type { OutboxDrainer } from "@platform/core/types/outbox/outbox-drainer";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { backoffDelay } from "@platform/core/utils/backoffDelay";
import { createMutex } from "@platform/core/utils/createMutex";
import { outboxWaitMs } from "@platform/core/utils/outboxWaitMs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { reportClientError } from "../errorReporting/errorReporter";
import type { OutboxEngine } from "../types/OutboxEngine";
import type { OutboxEngineOptions } from "../types/OutboxEngineOptions";
import { errorName } from "../utils/errorName";
import { isForeground } from "../utils/isForeground";
import { watchNetwork } from "../utils/watchNetwork";

const NO_ROWS: readonly OutboxRow[] = [];

/**
 * The offline outbox's engine, the same in every app: opens the store, runs the one drainer, and sends on launch, on
 * each save, on coming back to the app and on the network coming back. Everything it reads is the signed-in account's
 * alone, so a row is only ever sent as the account that wrote it. Storage that won't open is tried again, backing
 * off, on the next use. The app adds what it saves, retries and deletes on top, through `ready`, `exclusive` and
 * `saveLock`.
 */
export function useOutboxEngine<S>(options: OutboxEngineOptions<S>): OutboxEngine {
  // The first options: a new object each render never restarts the outbox.
  const [config] = useState(() => options);
  const [rows, setRows] = useState<readonly OutboxRow[]>(NO_ROWS);
  const [isOnline, setIsOnline] = useState(true);
  const [isWaitingToSync, setIsWaitingToSync] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [isStoreUnavailable, setIsStoreUnavailable] = useState(false);
  const [exclusive] = useState(createMutex);
  const [saveLock] = useState(createMutex);
  const opening = useRef<Promise<OutboxStore> | null>(null);
  const openFailures = useRef(0);
  const nextOpenAt = useRef(0);
  const lastOpenError = useRef<unknown>(null);
  const isMounted = useRef(true);
  const drainerRef = useRef<OutboxDrainer | null>(null);
  const isOnlineRef = useRef(true);
  const reads = useRef(0);
  const refreshRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Reads in a row that failed: retried backing off, and reported once per streak.
  const refreshFailures = useRef(0);

  // Reads the account's rows again; an answer overtaken by a later read is dropped. Throws if the store does.
  const read = useCallback(async (): Promise<void> => {
    const readNumber = ++reads.current;
    const accountId = config.accountId();
    const pending = opening.current;
    if (pending === null) return;
    // A store that won't open has been reported where it was opened.
    const store = await pending.catch(() => null);
    if (store === null) return;
    const next = accountId === null ? NO_ROWS : (await store.list(accountId)).filter(config.keepRow);
    if (readNumber !== reads.current || !isMounted.current) return;
    const drainer = drainerRef.current;
    const sending = drainer?.sendingId() ?? null;
    const now = Date.now();
    const waiting = config.sendable(next);
    const isPaused = drainer?.isPaused() ?? false;
    // By what the sends came to, not what NetInfo says (a phone can be "online" with the server out of reach): every
    // waiting row has failed at least once and none has got through since, or each is waiting out a long backoff.
    const isFailing = waiting.every((row) => row.attempts > 0);
    const isBackingOff = sending === null && waiting.every((row) => outboxWaitMs(row.next_attempt_at, now) > config.syncingWaitMs);
    setRows(next);
    setSendingId(sending);
    setIsWaitingToSync(waiting.length > 0 && (isPaused || isFailing || isBackingOff));
  }, [config]);

  // A failed read never fails what asked for it: it's reported (by kind only) and tried again shortly.
  const refresh = useCallback((): void => {
    const attempt = (): void => {
      read().then(
        () => {
          refreshFailures.current = 0;
        },
        (error: unknown) => {
          refreshFailures.current += 1;
          if (refreshFailures.current === 1) {
            reportClientError({ description: `Couldn't read the ${config.noun} waiting on this phone`, code: errorName(error) });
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
  }, [read, config]);

  const attach = useCallback(
    (store: OutboxStore): void => {
      if (drainerRef.current !== null || !isMounted.current) return;
      drainerRef.current = createOutboxDrainer({
        store,
        senders: config.senders,
        exclusive,
        accountId: config.accountId,
        isOnline: () => isOnlineRef.current,
        isHeld: config.isHeld,
        now: Date.now,
        random: Math.random,
        onChange: refresh,
        onStoreError: (error) => reportClientError({ description: `Couldn't read or update the ${config.noun} waiting on this phone`, code: errorName(error) }),
        onSent: config.onSent,
      });
    },
    [config, exclusive, refresh],
  );

  // The store, opened once. One that wouldn't open is tried again on the next use, once its backoff is over.
  const ready = useCallback((): Promise<OutboxStore> => {
    if (opening.current !== null) return opening.current;
    if (Date.now() < nextOpenAt.current) return Promise.reject(lastOpenError.current);
    const attempt = config.openStore().then(
      (store) => {
        openFailures.current = 0;
        if (isMounted.current) setIsStoreUnavailable(false);
        attach(store);
        // Run as a promise so housekeeping that throws at once is reported like one that rejects, and never breaks the open.
        Promise.resolve()
          .then(() => config.onStoreOpened?.(store))
          .catch((error: unknown) => {
            reportClientError({ description: `Couldn't tidy up the ${config.noun} kept on this phone`, code: errorName(error) });
          });
        return store;
      },
      (error: unknown) => {
        opening.current = null;
        openFailures.current += 1;
        if (isMounted.current) setIsStoreUnavailable(true);
        lastOpenError.current = error;
        nextOpenAt.current = Date.now() + backoffDelay(openFailures.current, Math.random(), null);
        if (openFailures.current === 1) reportClientError({ description: `Couldn't open the phone's store of unsynced ${config.noun}`, code: errorName(error) });
        throw error;
      },
    );
    opening.current = attempt;
    return attempt;
  }, [config, attach]);

  const drainNow = useCallback(
    (isReconnect = false): void => {
      ready().then(
        (store) => {
          // Again after a remount: the drainer stops with the screens, the store stays open.
          attach(store);
          refresh();
          // What the app takes in first (notes shared to the phone), so this very drain sends it.
          const beforeDrain = config.beforeDrain?.(store) ?? Promise.resolve();
          void beforeDrain
            .catch((error: unknown) => {
              reportClientError({ description: `Couldn't take in the ${config.noun} waiting to be sent`, code: errorName(error) });
            })
            .then(() => {
              refresh();
              return drainerRef.current?.drain({ isReconnect });
            });
        },
        () => undefined,
      );
    },
    [ready, attach, refresh, config],
  );

  const drain = useCallback((): void => drainNow(), [drainNow]);
  const resume = useCallback((): void => drainerRef.current?.resume(), []);

  useEffect(() => {
    isMounted.current = true;
    drainNow();
    const appState = AppState.addEventListener("change", (state) => {
      if (!isForeground(state)) return;
      // Back in the app is when a renewed sign-in is likeliest: a 401's stop gets another try.
      drainerRef.current?.resume();
      drainNow();
    });
    const stopWatching = watchNetwork((isConnected) => {
      const wasOnline = isOnlineRef.current;
      isOnlineRef.current = isConnected;
      setIsOnline(isConnected);
      if (isConnected && !wasOnline) drainNow(true);
    });
    const stopSession = config.subscribeSession(() => {
      if (config.accountId() !== null) drainerRef.current?.resume();
      drainNow();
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
  }, [drainNow, config]);

  return useMemo(
    () => ({ rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, ready, exclusive, saveLock, drain, refresh, resume }),
    [rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, ready, exclusive, saveLock, drain, refresh, resume],
  );
}
