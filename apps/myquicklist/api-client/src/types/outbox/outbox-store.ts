import type { NewOutboxEntry } from "./new-outbox-entry";
import type { OutboxEntry } from "./outbox-entry";
import type { OutboxEntryChanges } from "./outbox-entry-changes";

/** Where notes wait on the phone: SQLite on a device, a map in tests. */
export interface OutboxStore {
  /** The account's notes, oldest first. */
  list: (accountId: string) => Promise<OutboxEntry[]>;
  count: (accountId: string) => Promise<number>;
  /** Adds one at the end of the line; a client_id already waiting is left as it is. */
  add: (entry: NewOutboxEntry) => Promise<void>;
  update: (clientId: string, changes: OutboxEntryChanges) => Promise<void>;
  /** True when it was there to remove. */
  remove: (clientId: string) => Promise<boolean>;
  /** Drops every note the account has waiting: on signing out. */
  clearAccount: (accountId: string) => Promise<void>;
}
