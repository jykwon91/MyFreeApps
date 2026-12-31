import { MORE_COPY } from "../constants/more";
import { OUTBOX_COPY } from "../constants/outbox";

/** What the sign-out confirm says about visits still on the phone: none, how many items, or that they couldn't be checked. */
export function signOutConfirmBody(isStoreUnavailable: boolean, unsyncedCount: number): string {
  if (isStoreUnavailable) return OUTBOX_COPY.signOutUnchecked;
  if (unsyncedCount === 0) return MORE_COPY.confirmBody;
  return OUTBOX_COPY.signOutWaiting(unsyncedCount);
}
