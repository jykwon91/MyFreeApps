import { ENQUEUE_RESULT, OUTBOX_LIMIT, OUTBOX_SYNCING_WAIT_MS } from "@myfoodlog/api-client/constants/outbox";
import type { FoodLogSent } from "@myfoodlog/api-client/types/outbox/food-log-sent";
import type { EnqueueResult } from "@myfoodlog/api-client/types/outbox/enqueue-result";
import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import { createFoodLogSenders } from "@myfoodlog/api-client/utils/foodLogSenders";
import { planVisitRows, rowsNotStored, visitClientIdOf, withDependency } from "@myfoodlog/api-client/utils/visitOutbox";
import { VISIT_LIST_TAG } from "@myfoodlog/api-client/constants/apiTags";
import { foodLogApi } from "@myfoodlog/api-client/store/foodLogApi";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { outboxAccountKey } from "@platform/core/utils/outboxAccountKey";
import { reportClientError, useOutboxEngine } from "@platform/mobile";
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
  // The open store, for the check after each send of whether a visit's last dish or photo has gone.
  const storeInUse = useRef<OutboxStore | null>(null);

  /** The visit cards show a visit's dishes and photos, so they reload once its last one is sent, not after each. */
  async function reloadVisitCardsWhenWhole(sent: OutboxRow): Promise<void> {
    const visitClientId = visitClientIdOf(sent);
    const store = storeInUse.current;
    if (visitClientId === null || store === null) return;
    try {
      const waiting = await store.list(sent.account_id);
      if (!waiting.some((row) => visitClientIdOf(row) === visitClientId)) dispatch(foodLogApi.util.invalidateTags([VISIT_LIST_TAG]));
    } catch (error) {
      reportClientError({ description: "Couldn't check whether a sent visit is whole, so its card may be out of date", error });
    }
  }
  const { rows, sendingId, isOnline, isWaitingToSync, isStoreUnavailable, ready, exclusive, saveLock, drain, refresh, resume } = useOutboxEngine<FoodLogSent>({
    openStore,
    senders,
    accountId: outboxAccount,
    subscribeSession: session.subscribe,
    keepRow: isFoodLogRow,
    sendable: sendableRows,
    isHeld: () => false,
    onSent: (row) => {
      // Its photo is on the server: the copy on the phone has done its job.
      releasePhotosOf([row]);
      void reloadVisitCardsWhenWhole(row);
    },
    onStoreOpened: async (store) => {
      storeInUse.current = store;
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
        const stored = await store.list(accountId);
        const ids = new Map(stored.map((row) => [row.client_id, row.id]));
        const toAdd = rowsNotStored(planVisitRows({ ...submission, account: accountId }), ids);
        if (stored.length + toAdd.length > OUTBOX_LIMIT) return ENQUEUE_RESULT.FULL;
        const added: string[] = [];
        try {
          for (const row of toAdd) {
            ids.set(row.row.client_id, await store.add(withDependency(row, ids)));
            added.push(row.row.client_id);
          }
        } catch (error) {
          // A visit without its dishes, or a photo without its visit, would be sent as if it were whole. Only what this
          // save added goes: a place an earlier visit is waiting on stays.
          await exclusive(async () => {
            for (const clientId of added) await store.remove(clientId);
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
