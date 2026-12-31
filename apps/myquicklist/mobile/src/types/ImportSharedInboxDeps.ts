import type { Mutex } from "@platform/core/types/outbox/mutex";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import type { SharedInboxStorage } from "./SharedInboxStorage";

export interface ImportSharedInboxDeps {
  /** The drop box, or null where the phone has none (Android, or a build without the App Group). */
  storage: SharedInboxStorage | null;
  store: OutboxStore;
  /** The outbox's saves take turns on this, so the cap holds. */
  saveLock: Mutex;
  /** The signed-in account as the outbox keys its rows, or null when signed out. */
  accountId: () => string | null;
  newOwnerId: () => string;
  /** Told a code for each file that wasn't imported; never any words. */
  report: (code: string) => void;
}
