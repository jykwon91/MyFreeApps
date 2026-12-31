import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxRowChanges } from "@platform/core/types/outbox/outbox-row-changes";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { openDatabaseAsync } from "expo-sqlite";
import { OUTBOX_COLUMNS, OUTBOX_TABLE } from "../constants/outboxSchema";
import type { OutboxRowRecord } from "../types/OutboxRowRecord";
import type { OutboxStoreOptions } from "../types/OutboxStoreOptions";
import { parseOutboxPayload } from "../utils/parseOutboxPayload";
import { prepareOutboxDatabase } from "./prepareOutboxDatabase";

function toRow(record: OutboxRowRecord): OutboxRow {
  return { ...record, payload: parseOutboxPayload(record.payload) };
}

/**
 * The outbox in SQLite on the phone: the only module with its SQL. A row is written before Save says anything, and
 * stays until the server has it (or the owner deletes it, or signs out), so something saved with no signal
 * survives the app being closed. Payloads are stored as typed, unencrypted, like the rest of the phone's app data.
 * Opening brings an older database to the current layout first (see prepareOutboxDatabase).
 */
export async function openOutboxStore(options: OutboxStoreOptions): Promise<OutboxStore> {
  const db = await openDatabaseAsync(options.name);
  await prepareOutboxDatabase(db, options.legacyTextKind);
  return {
    list: async (accountId: string): Promise<OutboxRow[]> =>
      (await db.getAllAsync<OutboxRowRecord>(`SELECT ${OUTBOX_COLUMNS} FROM ${OUTBOX_TABLE} WHERE account_id = ? ORDER BY id`, [accountId])).map(toRow),
    count: async (accountId: string): Promise<number> => {
      const row = await db.getFirstAsync<{ waiting: number }>(`SELECT COUNT(*) AS waiting FROM ${OUTBOX_TABLE} WHERE account_id = ?`, [accountId]);
      return row?.waiting ?? 0;
    },
    add: async (row: NewOutboxRow): Promise<number> => {
      if (row.payload === undefined) throw new Error("An outbox row needs a payload");
      await db.runAsync(
        // ON CONFLICT, not OR IGNORE: that would also swallow a broken CHECK.
        `INSERT INTO ${OUTBOX_TABLE} (client_id, account_id, kind, payload, file_uri, depends_on, attempts, next_attempt_at, status, captured_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (client_id) DO NOTHING`,
        [
          row.client_id,
          row.account_id,
          row.kind,
          JSON.stringify(row.payload),
          row.file_uri,
          row.depends_on,
          row.attempts,
          row.next_attempt_at,
          row.status,
          row.captured_at,
          new Date().toISOString(),
        ],
      );
      const saved = await db.getFirstAsync<{ id: number }>(`SELECT id FROM ${OUTBOX_TABLE} WHERE client_id = ?`, [row.client_id]);
      if (saved === null) throw new Error("The outbox row was not stored");
      return saved.id;
    },
    // Only these three columns ever change; a field left out keeps its value.
    update: async (clientId: string, changes: OutboxRowChanges): Promise<void> => {
      await db.runAsync(
        `UPDATE ${OUTBOX_TABLE} SET attempts = COALESCE(?, attempts), next_attempt_at = COALESCE(?, next_attempt_at), status = COALESCE(?, status) WHERE client_id = ?`,
        [changes.attempts ?? null, changes.next_attempt_at ?? null, changes.status ?? null, clientId],
      );
    },
    remove: async (clientId: string): Promise<boolean> => {
      const { changes } = await db.runAsync(`DELETE FROM ${OUTBOX_TABLE} WHERE client_id = ?`, [clientId]);
      return changes > 0;
    },
    clearAccount: async (accountId: string): Promise<void> => {
      await db.runAsync(`DELETE FROM ${OUTBOX_TABLE} WHERE account_id = ?`, [accountId]);
    },
    fileUris: async (): Promise<string[]> => {
      const rows = await db.getAllAsync<{ file_uri: string }>(`SELECT file_uri FROM ${OUTBOX_TABLE} WHERE file_uri IS NOT NULL`);
      return rows.map((saved) => saved.file_uri);
    },
  };
}
