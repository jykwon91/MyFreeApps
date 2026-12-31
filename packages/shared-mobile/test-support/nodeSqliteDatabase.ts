import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

/** Database files by name, so opening one again finds what was written, as on the phone. */
const files = new Map<string, DatabaseSync>();
const folders: string[] = [];

/** Puts a copy of a SQLite file on disk under `name`, so the next open finds it as the phone would: an existing database. */
export function installNodeSqliteFile(name: string, source: string): void {
  const folder = mkdtempSync(join(tmpdir(), "outbox-fixture-"));
  folders.push(folder);
  const copy = join(folder, "db.sqlite");
  copyFileSync(source, copy);
  files.set(name, new DatabaseSync(copy));
}

/** The part of expo-sqlite's database the outbox uses, over Node's own SQLite, so tests run the real SQL. */
export function openNodeSqliteDatabase(name: string) {
  let db = files.get(name);
  if (db === undefined) {
    db = new DatabaseSync(":memory:");
    files.set(name, db);
  }
  const file = db;
  return {
    execAsync: async (sql: string): Promise<void> => {
      file.exec(sql);
    },
    getAllAsync: async <T,>(sql: string, params: SQLInputValue[] = []): Promise<T[]> => file.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T,>(sql: string, params: SQLInputValue[] = []): Promise<T | null> => (file.prepare(sql).get(...params) as T | undefined) ?? null,
    runAsync: async (sql: string, params: SQLInputValue[] = []): Promise<{ changes: number; lastInsertRowId: number }> => {
      const result = file.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    // As expo-sqlite's: the work runs between BEGIN and COMMIT, and a throw rolls it all back.
    withTransactionAsync: async (task: () => Promise<void>): Promise<void> => {
      file.exec("BEGIN");
      try {
        await task();
        file.exec("COMMIT");
      } catch (error) {
        file.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

/** Closes and deletes every database file, between tests. */
export function deleteNodeSqliteDatabases(): void {
  for (const db of files.values()) db.close();
  files.clear();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
}
