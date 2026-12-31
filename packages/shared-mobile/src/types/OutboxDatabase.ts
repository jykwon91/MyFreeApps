import type { SQLiteDatabase } from "expo-sqlite";

/** The part of expo-sqlite's database the outbox uses: tests give it Node's SQLite instead. */
export type OutboxDatabase = Pick<SQLiteDatabase, "execAsync" | "getAllAsync" | "getFirstAsync" | "runAsync" | "withTransactionAsync">;
