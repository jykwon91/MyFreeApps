import { join } from "node:path";
import { openOutboxStore } from "../outbox/openOutboxStore";
import { deleteNodeSqliteDatabases, installNodeSqliteFile, openNodeSqliteDatabase } from "../../test-support/nodeSqliteDatabase";

// The copy of the third note fails when set: a write that dies part-way, as a full disk or a killed app would.
const mockFailing = { copyNumber: 0, copies: 0 };

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: (name: string) => {
    const db = jest.requireActual("../../test-support/nodeSqliteDatabase").openNodeSqliteDatabase(name);
    return Promise.resolve({
      ...db,
      runAsync: (sql: string, params: unknown[]) => {
        if (mockFailing.copyNumber > 0 && sql.includes("INSERT INTO outbox_v2") && ++mockFailing.copies === mockFailing.copyNumber) {
          return Promise.reject(new Error("disk full"));
        }
        return db.runAsync(sql, params);
      },
    });
  },
}));

const NAME = "outbox.db";
const ALICE = "alice@example.com";
const BOB = "bob@example.com";
// A database as MyQuickList's 1.0 wrote it: queued, backing-off, refused and another account's notes, with the id of a
// note already sent (5) used up and gone.
const V1_FILE = join(__dirname, "../../test-support/fixtures/outbox-v1.db");

const open = () => openOutboxStore({ name: NAME, legacyTextKind: "entry" });

function installV1(): void {
  installNodeSqliteFile(NAME, V1_FILE);
}

afterEach(() => {
  mockFailing.copyNumber = 0;
  mockFailing.copies = 0;
  deleteNodeSqliteDatabases();
});

describe("migrating the version 1 outbox", () => {
  it("keeps every note, with its state, tries and wait, as a row of the given kind with the words as payload", async () => {
    installV1();

    const store = await open();
    const alice = await store.list(ALICE);

    expect(alice).toEqual([
      expect.objectContaining({ id: 1, client_id: "c-queued", kind: "entry", payload: { text: "buy milk" }, status: "queued", attempts: 0, next_attempt_at: 0, captured_at: "2026-12-28T11:00:00.000Z" }),
      expect.objectContaining({ id: 2, client_id: "c-backoff", payload: { text: "call the plumber" }, status: "queued", attempts: 3, next_attempt_at: 1798545600000 }),
      expect.objectContaining({ id: 3, client_id: "c-poison", payload: { text: "it's a \"test\" 日本語\nsecond line" }, status: "failed", attempts: 1 }),
    ]);
    for (const migrated of alice) expect(migrated).toMatchObject({ account_id: ALICE, file_uri: null, depends_on: null, created_at: migrated.captured_at });
    expect(await store.list(BOB)).toEqual([expect.objectContaining({ id: 4, client_id: "c-bob", payload: { text: "bob's note" }, status: "queued" })]);
  });

  it("is one step: version 2 afterwards, the old table and its helper table gone, still WAL", async () => {
    installV1();
    await open();

    const file = openNodeSqliteDatabase(NAME);
    expect(await file.getFirstAsync<{ user_version: number }>("PRAGMA user_version")).toEqual({ user_version: 2 });
    const tables = await file.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(tables.map((table) => table.name)).toEqual(["outbox", "sqlite_sequence"]);
    const columns = await file.getAllAsync<{ name: string }>("PRAGMA table_info(outbox)");
    expect(columns.map((column) => column.name)).toEqual([
      "id", "client_id", "account_id", "kind", "payload", "file_uri", "depends_on", "attempts", "next_attempt_at", "status", "captured_at", "created_at",
    ]);
    expect(await file.getFirstAsync<{ journal_mode: string }>("PRAGMA journal_mode")).toEqual({ journal_mode: "wal" });
  });

  it("keeps a wait as the phone stored it, fractional milliseconds and all (the backoff's jitter writes them)", async () => {
    installV1();
    await openNodeSqliteDatabase(NAME).runAsync(
      "INSERT INTO outbox (client_id, account_id, text, captured_at, attempts, next_at, state) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ["c-jitter", ALICE, "jittered", "2026-12-28T11:30:00.000Z", 4, 1798694770658.47, "queued"],
    );

    const rows = await (await open()).list(ALICE);

    expect(rows.find((saved) => saved.client_id === "c-jitter")?.next_attempt_at).toBe(1798694770658.47);
  });

  it("opening again changes nothing and loses nothing", async () => {
    installV1();
    const first = await (await open()).list(ALICE);

    const again = await (await open()).list(ALICE);

    expect(again).toEqual(first);
    expect(again).toHaveLength(3);
  });

  it("goes on handing out ids past every one it ever gave, the sent note's included", async () => {
    installV1();
    const store = await open();

    const id = await store.add({
      client_id: "c-new", account_id: ALICE, kind: "entry", payload: { text: "new" }, file_uri: null, depends_on: null,
      attempts: 0, next_attempt_at: 0, status: "queued", captured_at: "2026-12-30T10:00:00.000Z",
    });

    expect(id).toBe(6);
  });

  it("reopens a migrated table unchanged, and never lowers a newer user_version", async () => {
    installV1();
    const first = await (await open()).list(ALICE);
    await openNodeSqliteDatabase(NAME).execAsync("PRAGMA user_version = 3");

    const again = await (await open()).list(ALICE);

    expect(again).toEqual(first);
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync("PRAGMA user_version")).toEqual({ user_version: 3 });
  });

  it("raises a migrated table's user_version when it was left lower", async () => {
    installV1();
    await open();
    await openNodeSqliteDatabase(NAME).execAsync("PRAGMA user_version = 1");

    await open();

    expect(await openNodeSqliteDatabase(NAME).getFirstAsync("PRAGMA user_version")).toEqual({ user_version: 2 });
  });

  it("migrates an empty version 1 table, and one that has never held a note", async () => {
    const file = openNodeSqliteDatabase(NAME);
    await file.execAsync(`
      CREATE TABLE outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL, text TEXT NOT NULL,
        captured_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0,
        state TEXT NOT NULL CHECK (state IN ('queued', 'failed')));
      PRAGMA user_version = 1;`);

    const store = await open();

    expect(await store.list(ALICE)).toEqual([]);
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync("PRAGMA user_version")).toEqual({ user_version: 2 });
  });

  it("rolls back to the untouched version 1 table when the copy fails, so a note is never lost", async () => {
    installV1();
    mockFailing.copyNumber = 3;

    await expect(open()).rejects.toThrow("disk full");

    const tables = await openNodeSqliteDatabase(NAME).getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(tables.map((table) => table.name)).toEqual(["outbox", "sqlite_sequence"]);
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync<{ total: number }>("SELECT COUNT(*) AS total FROM outbox")).toEqual({ total: 4 });
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync("PRAGMA user_version")).toEqual({ user_version: 1 });
  });

  it("migrates on the next open once the failure is gone, with every note", async () => {
    installV1();
    mockFailing.copyNumber = 2;
    await expect(open()).rejects.toThrow("disk full");
    mockFailing.copyNumber = 0;

    const store = await open();

    expect((await store.list(ALICE)).map((saved) => saved.client_id)).toEqual(["c-queued", "c-backoff", "c-poison"]);
    expect(await store.count(BOB)).toBe(1);
  });

  it("refuses to open a version 1 database when no kind was given for its notes, rather than guess", async () => {
    installV1();

    await expect(openOutboxStore({ name: NAME })).rejects.toThrow(/no kind was given/);
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync<{ total: number }>("SELECT COUNT(*) AS total FROM outbox")).toEqual({ total: 4 });
  });

  it("starts a database that doesn't exist yet at version 2", async () => {
    const store = await open();

    expect(await store.list(ALICE)).toEqual([]);
    expect(await openNodeSqliteDatabase(NAME).getFirstAsync("PRAGMA user_version")).toEqual({ user_version: 2 });
  });
});
