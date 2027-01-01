import {
  OUTBOX_INDEXES_SQL,
  OUTBOX_MIGRATION_TABLE,
  OUTBOX_SCHEMA_VERSION,
  OUTBOX_TABLE,
  outboxTableSql,
} from "../constants/outboxSchema";
import type { LegacyOutboxRow } from "../types/LegacyOutboxRow";
import type { OutboxDatabase } from "../types/OutboxDatabase";

/**
 * Moves a version 1 outbox (notes with a `text` column) to the current layout without losing a row. In one
 * transaction: the rows are copied into a new table, counted, and only then does the new table take the old one's
 * place; any failure rolls back to the untouched version 1 table. Row ids (`seq`) are kept, and so is the highest
 * id ever handed out, so an id of a row already gone is never given to a new one. Each note becomes a row of
 * `kind` with `{"text": ...}` as its payload; queued and failed notes keep their state, attempts and waits.
 */
export async function migrateLegacyOutbox(db: OutboxDatabase, kind: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    const hasSequences = await db.getFirstAsync<{ found: number }>("SELECT COUNT(*) AS found FROM sqlite_master WHERE name = 'sqlite_sequence'");
    const issued = hasSequences !== null && hasSequences.found > 0
      ? await db.getFirstAsync<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = ?", [OUTBOX_TABLE])
      : null;
    const legacy = await db.getAllAsync<LegacyOutboxRow>(
      `SELECT seq, client_id, account_id, text, captured_at, attempts, next_at, state FROM ${OUTBOX_TABLE} ORDER BY seq`,
    );

    await db.execAsync(`DROP TABLE IF EXISTS ${OUTBOX_MIGRATION_TABLE}`);
    await db.execAsync(outboxTableSql(OUTBOX_MIGRATION_TABLE));
    for (const row of legacy) {
      await db.runAsync(
        `INSERT INTO ${OUTBOX_MIGRATION_TABLE} (id, client_id, account_id, kind, payload, file_uri, depends_on, attempts, next_attempt_at, status, captured_at, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
        [row.seq, row.client_id, row.account_id, kind, JSON.stringify({ text: row.text }), row.attempts, row.next_at, row.state, row.captured_at, row.captured_at],
      );
    }

    const copied = await db.getFirstAsync<{ copied: number }>(`SELECT COUNT(*) AS copied FROM ${OUTBOX_MIGRATION_TABLE}`);
    if (copied?.copied !== legacy.length) throw new Error(`The outbox migration copied ${copied?.copied ?? 0} of ${legacy.length} rows`);

    await db.execAsync(`DROP TABLE ${OUTBOX_TABLE}`);
    await db.execAsync(`ALTER TABLE ${OUTBOX_MIGRATION_TABLE} RENAME TO ${OUTBOX_TABLE}`);
    if (issued !== null) {
      const raised = await db.runAsync("UPDATE sqlite_sequence SET seq = ? WHERE name = ? AND seq < ?", [issued.seq, OUTBOX_TABLE, issued.seq]);
      if (raised.changes === 0) {
        const present = await db.getFirstAsync<{ found: number }>("SELECT COUNT(*) AS found FROM sqlite_sequence WHERE name = ?", [OUTBOX_TABLE]);
        if (present?.found === 0) await db.runAsync("INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)", [OUTBOX_TABLE, issued.seq]);
      }
    }
    await db.execAsync(OUTBOX_INDEXES_SQL);
    await db.execAsync(`PRAGMA user_version = ${OUTBOX_SCHEMA_VERSION}`);
  });
}
