import type { NewOutboxRow } from "./new-outbox-row";
import type { OutboxRow } from "./outbox-row";
import type { OutboxRowChanges } from "./outbox-row-changes";

/** Where rows wait on the phone: SQLite on a device, a map in tests. */
export interface OutboxStore {
  /** The account's rows, oldest first. */
  list: (accountId: string) => Promise<OutboxRow[]>;
  count: (accountId: string) => Promise<number>;
  /** Adds one at the end of the line; a client_id already waiting is left as it is. Resolves to that row's id, new or not. */
  add: (row: NewOutboxRow) => Promise<number>;
  update: (clientId: string, changes: OutboxRowChanges) => Promise<void>;
  /** True when it was there to remove. */
  remove: (clientId: string) => Promise<boolean>;
  /** Drops every row the account has waiting: on signing out. */
  clearAccount: (accountId: string) => Promise<void>;
  /** The file every row of every account keeps (a photo), for sweeping files no row points to. */
  fileUris: () => Promise<string[]>;
}
