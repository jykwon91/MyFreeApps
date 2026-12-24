import type { SyncFailureAction } from "@/types/syncFailureAction";

/** How a failed sync's notice reads, and which action it offers. */
export interface SyncFailureDisplay {
  message: string;
  action: SyncFailureAction;
}
