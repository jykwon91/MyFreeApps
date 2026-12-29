import { DELETE_ACCOUNT_COPY } from "../constants/deleteAccount";
import { notesCount } from "./notesCount";

/** What the delete screen says about notes still on the phone: nothing extra, how many will be lost, or that they couldn't be checked. */
export function deleteAccountWarning(isStoreUnavailable: boolean, unsyncedCount: number): string {
  if (isStoreUnavailable) return `${DELETE_ACCOUNT_COPY.warning} ${DELETE_ACCOUNT_COPY.unchecked}`;
  if (unsyncedCount === 0) return DELETE_ACCOUNT_COPY.warning;
  return `${DELETE_ACCOUNT_COPY.warning} ${DELETE_ACCOUNT_COPY.unsyncedLost(notesCount(unsyncedCount), unsyncedCount)}`;
}
