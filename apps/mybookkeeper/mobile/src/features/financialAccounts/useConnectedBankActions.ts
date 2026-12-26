import { PLAID_ITEM_STATUS_ACTIVE } from "@mybookkeeper/api-client/constants/plaidItemStatuses";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { plaidApi, useDisconnectPlaidItemMutation, useSyncPlaidItemMutation } from "@mybookkeeper/api-client/store/plaidApi";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import { describeSyncChanges } from "@mybookkeeper/api-client/utils/plaidItemFormat";
import { useToast } from "@platform/mobile";
import { useDispatch } from "react-redux";
import { WRITE_RESULT } from "../../constants/writeResults";
import type { AppDispatch } from "../../lib/store";
import { useWrite } from "../../lib/useWrite";
import type { PlaidWriteFailure } from "../../types/PlaidWriteFailure";
import { plaidDisconnectFailure } from "../../utils/plaidDisconnectFailure";
import { plaidSyncFailure } from "../../utils/plaidSyncFailure";

/** Sync now and Disconnect for one bank connection, each told in a toast, one at a time per button. */
export function useConnectedBankActions(item: PlaidItem) {
  const { showToast } = useToast();
  const dispatch = useDispatch<AppDispatch>();
  const [syncItem] = useSyncPlaidItemMutation();
  const [disconnectItem] = useDisconnectPlaidItemMutation();
  const syncing = useWrite();
  const disconnecting = useWrite();

  function told(failure: PlaidWriteFailure, variant: "error" | "success"): void {
    // A connection that is already gone leaves a stale row: reload the list so it drops out.
    if (failure.isGone) dispatch(plaidApi.util.invalidateTags([{ type: "PlaidItem", id: "LIST" }]));
    showToast(failure.message, variant);
  }

  async function sync(): Promise<void> {
    const outcome: { failure: PlaidWriteFailure | null; status: PlaidItem["status"] | null; changes: string } = { failure: null, status: null, changes: "" };
    const result = await syncing.run(async () => {
      try {
        const synced = await syncItem(item.id).unwrap();
        outcome.status = synced.status;
        outcome.changes = describeSyncChanges(synced);
      } catch (error) {
        outcome.failure = plaidSyncFailure(error);
        throw error;
      }
    });
    if (result === WRITE_RESULT.busy || result === WRITE_RESULT.cancelled) return;
    if (outcome.failure) told(outcome.failure, "error");
    else if (outcome.status === PLAID_ITEM_STATUS_ACTIVE) showToast(MSG.synced(outcome.changes));
    else showToast(MSG.needsSignIn, "error");
  }

  async function disconnect(): Promise<void> {
    const outcome: { failure: PlaidWriteFailure | null } = { failure: null };
    const result = await disconnecting.run(async () => {
      try {
        await disconnectItem(item.id).unwrap();
      } catch (error) {
        outcome.failure = plaidDisconnectFailure(error);
        throw error;
      }
    });
    if (result === WRITE_RESULT.busy || result === WRITE_RESULT.cancelled) return;
    // Already gone is what was asked for, so it isn't told as an error.
    if (outcome.failure) told(outcome.failure, outcome.failure.isGone ? "success" : "error");
    else showToast(MSG.disconnected);
  }

  return { sync, disconnect, isSyncing: syncing.isBusy, isDisconnecting: disconnecting.isBusy };
}
