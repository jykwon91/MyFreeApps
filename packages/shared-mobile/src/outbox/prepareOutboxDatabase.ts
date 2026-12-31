import { OUTBOX_INDEXES_SQL, OUTBOX_SCHEMA_VERSION, OUTBOX_TABLE, outboxTableSql } from "../constants/outboxSchema";
import type { OutboxDatabase } from "../types/OutboxDatabase";
import { migrateLegacyOutbox } from "./migrateLegacyOutbox";

/**
 * Brings the database to the current layout. What the table looks like decides, not user_version alone, so a
 * migrated table is never taken for a version 1 one, and user_version is only ever raised, never lowered. Safe to
 * run on every open. (An older build can't open a migrated table at all: its setup SQL fails on the missing `seq`
 * column, so it can neither read nor change it.)
 */
export async function prepareOutboxDatabase(db: OutboxDatabase, legacyTextKind: string | undefined): Promise<void> {
  await db.execAsync("PRAGMA journal_mode = WAL");
  const columns = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${OUTBOX_TABLE})`)).map((column) => column.name);
  if (columns.length === 0) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(outboxTableSql(OUTBOX_TABLE));
      await db.execAsync(OUTBOX_INDEXES_SQL);
      await db.execAsync(`PRAGMA user_version = ${OUTBOX_SCHEMA_VERSION}`);
    });
    return;
  }
  if (columns.includes("payload")) {
    const stored = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
    await db.execAsync(OUTBOX_INDEXES_SQL);
    if ((stored?.user_version ?? 0) < OUTBOX_SCHEMA_VERSION) await db.execAsync(`PRAGMA user_version = ${OUTBOX_SCHEMA_VERSION}`);
    return;
  }
  if (!columns.includes("text")) throw new Error("The outbox table has a layout this build doesn't know");
  if (legacyTextKind === undefined) throw new Error("The outbox table is the old layout and no kind was given to migrate its notes to");
  await migrateLegacyOutbox(db, legacyTextKind);
}
