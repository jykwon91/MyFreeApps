import { OUTBOX_COPY } from "../constants/outbox";
import type { OfflineBannerState } from "../types/OfflineBannerState";

/** Offline: say notes stay on the phone (and how many wait). Online with notes waiting: a quiet "Syncing". Otherwise nothing. */
export function offlineBannerState(isOnline: boolean, queuedCount: number): OfflineBannerState | null {
  if (!isOnline) {
    const message = queuedCount === 0 ? `${OUTBOX_COPY.offline}.` : OUTBOX_COPY.offlineWaiting(queuedCount);
    return { message, tone: "warning" };
  }
  if (queuedCount === 0) return null;
  return { message: OUTBOX_COPY.syncing(queuedCount), tone: "info" };
}
