import { OUTBOX_STATE } from "@myquicklist/api-client/constants/outbox";
import type { NewOutboxEntry } from "@myquicklist/api-client/types/outbox/new-outbox-entry";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { OutboxEntryChanges } from "@myquicklist/api-client/types/outbox/outbox-entry-changes";
import type { OutboxStore } from "@myquicklist/api-client/types/outbox/outbox-store";
import { openDatabaseAsync } from "expo-sqlite";
import { OUTBOX_DB_NAME, OUTBOX_SCHEMA_VERSION } from "../../constants/outboxDb";

const COLUMNS = "seq, client_id, account_id, text, captured_at, attempts, next_at, state";

// Safe to run on every open. A later change to the table reads user_version first and migrates from it.
const CREATE = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL,
    text TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_at INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL CHECK (state IN ('${OUTBOX_STATE.QUEUED}', '${OUTBOX_STATE.FAILED}'))
  );
  CREATE INDEX IF NOT EXISTS outbox_account_seq ON outbox (account_id, seq);
  PRAGMA user_version = ${OUTBOX_SCHEMA_VERSION};
`;

/**
 * The outbox in SQLite on the phone: the only module with its SQL. A row is written before Save says anything, and
 * stays until the server has the note (or the owner deletes it, or signs out), so a note jotted with no signal
 * survives the app being closed. The words are stored as typed, unencrypted, like the rest of the phone's app data.
 */
export async function openOutboxDb(): Promise<OutboxStore> {
  const db = await openDatabaseAsync(OUTBOX_DB_NAME);
  await db.execAsync(CREATE);
  return {
    list: (accountId: string): Promise<OutboxEntry[]> =>
      db.getAllAsync<OutboxEntry>(`SELECT ${COLUMNS} FROM outbox WHERE account_id = ? ORDER BY seq`, [accountId]),
    count: async (accountId: string): Promise<number> => {
      const row = await db.getFirstAsync<{ waiting: number }>("SELECT COUNT(*) AS waiting FROM outbox WHERE account_id = ?", [accountId]);
      return row?.waiting ?? 0;
    },
    add: async (entry: NewOutboxEntry): Promise<void> => {
      await db.runAsync(
        // ON CONFLICT, not OR IGNORE: that would also swallow a broken CHECK.
        "INSERT INTO outbox (client_id, account_id, text, captured_at, attempts, next_at, state) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (client_id) DO NOTHING",
        [entry.client_id, entry.account_id, entry.text, entry.captured_at, entry.attempts, entry.next_at, entry.state],
      );
    },
    // Only these three columns ever change; a field left out keeps its value.
    update: async (clientId: string, changes: OutboxEntryChanges): Promise<void> => {
      await db.runAsync(
        "UPDATE outbox SET attempts = COALESCE(?, attempts), next_at = COALESCE(?, next_at), state = COALESCE(?, state) WHERE client_id = ?",
        [changes.attempts ?? null, changes.next_at ?? null, changes.state ?? null, clientId],
      );
    },
    remove: async (clientId: string): Promise<boolean> => {
      const { changes } = await db.runAsync("DELETE FROM outbox WHERE client_id = ?", [clientId]);
      return changes > 0;
    },
    clearAccount: async (accountId: string): Promise<void> => {
      await db.runAsync("DELETE FROM outbox WHERE account_id = ?", [accountId]);
    },
  };
}
