import { OUTBOX_COPY } from "../constants/outbox";
import type { OfflineBannerState } from "../types/OfflineBannerState";

/**
 * Offline: say notes stay on the phone (and how many wait). Online with notes waiting: a quiet "Syncing", or
 * "Waiting to sync" when none will go for a while (stopped until signed in again, or backing off). Otherwise nothing.
 */
export function offlineBannerState(isOnline: boolean, queuedCount: number, isWaitingToSync: boolean): OfflineBannerState | null {
  if (!isOnline) {
    const message = queuedCount === 0 ? `${OUTBOX_COPY.offline}.` : OUTBOX_COPY.offlineWaiting(queuedCount);
    return { message, tone: "warning" };
  }
  if (queuedCount === 0) return null;
  const message = isWaitingToSync ? OUTBOX_COPY.waitingToSync(queuedCount) : OUTBOX_COPY.syncing(queuedCount);
  return { message, tone: "info" };
}
