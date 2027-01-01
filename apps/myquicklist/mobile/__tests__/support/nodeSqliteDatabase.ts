import { DatabaseSync, type SQLInputValue } from "node:sqlite";

/** Database files by name, so opening one again finds what was written, as on the phone. */
const files = new Map<string, DatabaseSync>();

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
    getAllAsync: async <T,>(sql: string, params: SQLInputValue[]): Promise<T[]> => file.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T,>(sql: string, params: SQLInputValue[]): Promise<T | null> => (file.prepare(sql).get(...params) as T | undefined) ?? null,
    runAsync: async (sql: string, params: SQLInputValue[]): Promise<{ changes: number; lastInsertRowId: number }> => {
      const result = file.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
  };
}

/** Deletes every database file, between tests. */
export function deleteNodeSqliteDatabases(): void {
  for (const db of files.values()) db.close();
  files.clear();
}
