import { OUTBOX_COPY } from "../constants/outbox";

export interface SyncBannerState {
  message: string;
  tone: "info" | "warning";
}

/**
 * What the Now tab says about visits on the phone, or null for nothing: offline, they stay here (and how many wait); back
 * online, a quiet "Syncing" (or "Waiting to sync" when none will go for a while) until they've gone.
 */
export function syncBannerState(options: { isOnline: boolean; summary: string; hasQueued: boolean; isWaitingToSync: boolean; isStoreUnavailable: boolean }): SyncBannerState | null {
  const { isOnline, summary, hasQueued, isWaitingToSync, isStoreUnavailable } = options;
  if (isStoreUnavailable) return { message: OUTBOX_COPY.storeUnavailable, tone: "warning" };
  if (!isOnline) return { message: hasQueued ? OUTBOX_COPY.offlineWaiting(summary) : OUTBOX_COPY.offline, tone: "warning" };
  if (!hasQueued) return null;
  return isWaitingToSync ? { message: OUTBOX_COPY.waitingToSync(summary), tone: "warning" } : { message: OUTBOX_COPY.syncing(summary), tone: "info" };
}
