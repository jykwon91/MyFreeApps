import { DELETE_ACCOUNT_COPY } from "../constants/deleteAccount";
import { OUTBOX_COPY } from "../constants/outbox";

/** The delete screen's warning, with how many items saved on the phone won't sync, or that they couldn't be checked. */
export function deleteAccountWarning(isStoreUnavailable: boolean, unsyncedCount: number): string {
  if (isStoreUnavailable) return `${DELETE_ACCOUNT_COPY.warning} ${OUTBOX_COPY.signOutUnchecked}`;
  if (unsyncedCount === 0) return DELETE_ACCOUNT_COPY.warning;
  return `${DELETE_ACCOUNT_COPY.warning} ${OUTBOX_COPY.deleteAccountWaiting(unsyncedCount)}`;
}
