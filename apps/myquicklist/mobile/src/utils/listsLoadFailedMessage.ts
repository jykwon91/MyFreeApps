import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { OUTBOX_COPY } from "../constants/outbox";

/** Why the lists didn't load: offline (and notes still save on the phone), or the server failed. */
export function listsLoadFailedMessage(isOnline: boolean): string {
  return isOnline ? LISTS_COPY.loadFailed : OUTBOX_COPY.listsOffline;
}
