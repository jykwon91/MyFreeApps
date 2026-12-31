import { ENQUEUE_RESULT, OUTBOX_LIMIT, OUTBOX_SYNCING_WAIT_MS } from "@myfoodlog/api-client/constants/outbox";
import type { FoodLogSent } from "@myfoodlog/api-client/types/outbox/food-log-sent";
import type { EnqueueResult } from "@myfoodlog/api-client/types/outbox/enqueue-result";
import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import { createFoodLogSenders } from "@myfoodlog/api-client/utils/foodLogSenders";
import { planVisitRows, withDependency } from "@myfoodlog/api-client/utils/visitOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { outboxAccountKey } from "@platform/core/utils/outboxAccountKey";
import { useOutboxEngine } from "@platform/mobile";
import { useCallback, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { session } from "../../lib/session";
import type { AppDispatch } from "../../lib/store";
import type { Outbox } from "../../types/Outbox";
import { isFoodLogRow } from "../../utils/foodLogRows";
import { outboxAccount, signedInAccount } from "../../utils/outboxAccount";
import { photoFormFor, releasePhotosOf, sweepOrphanedPhotos } from "../../utils/photoFiles";
import { sendableRows } from "../../utils/sendableRows";

/**
 * The outbox behind OutboxProvider: the shared engine (opens the store, runs the one drainer, sends on launch, on each
 * save, on coming back to the app and on the network coming back) plus what MyFoodLog does with it: save a visit
 * with its place, dishes and photos, retry or delete one, and clear an account's rows with their files. Everything it
 * reads and changes is the signed-in account's alone, so a visit is only ever sent as the account that wrote it.
 */
export function useOutboxState(openStore: () => Promise<OutboxStore>): Outbox {
  const dispatch = useDispatch<AppDispatch>();
  // Built once: its senders keep the ids of the places and visits they have learned.
  const [senders] = useState(() => createFoodLogSenders({ dispatch, now: Date.now, photoForm: photoFormFor }));
  // Once per launch, on the first open: a later reopen (after a failed open) could meet photos in a form that is open now.
  const hasSwept = useRef(false);
  const { rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, ready, exclusive, saveLock, drain, refresh, resume } = useOutboxEngine<FoodLogSent>({
    openStore,
    senders,
    accountId: outboxAccount,
    subscribeSession: session.subscribe,
    keepRow: isFoodLogRow,
    sendable: sendableRows,
    isHeld: () => false,
    // Its photo is on the server: the copy on the phone has done its job.
    onSent: (row) => releasePhotosOf([row]),
    onStoreOpened: async (store) => {
      if (hasSwept.current) return;
      hasSwept.current = true;
      await sweepOrphanedPhotos(store);
    },
    syncingWaitMs: OUTBOX_SYNCING_WAIT_MS,
    noun: "visits",
  });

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
      else refresh();
      return result;
    },
    [ready, saveLock, exclusive, drain, refresh],
  );

  const retry = useCallback(
    async (clientIds: readonly string[]): Promise<void> => {
      const store = await ready();
      resume();
      // Not under the send lock: a refused row is never the one on its way.
      for (const clientId of clientIds) await store.update(clientId, { status: OUTBOX_STATUS.QUEUED, attempts: 0, next_attempt_at: 0 });
      drain();
    },
    [ready, resume, drain],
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
      refresh();
    },
    [exclusive, ready, refresh],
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
      refresh();
    },
    [exclusive, ready, refresh],
  );

  return useMemo(
    () => ({ rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, isFull: rows.length >= OUTBOX_LIMIT, enqueueVisit, retry, discard, clearAccount }),
    [rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, enqueueVisit, retry, discard, clearAccount],
  );
}
