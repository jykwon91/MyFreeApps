import type { NewOutboxEntry } from "@myquicklist/api-client/types/outbox/new-outbox-entry";
import { openOutboxDb } from "../src/features/outbox/outboxDb";
import { deleteNodeSqliteDatabases, openNodeSqliteDatabase } from "./support/nodeSqliteDatabase";

jest.unmock("../src/features/outbox/outboxDb");
jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: (name: string) => Promise.resolve(jest.requireActual("./support/nodeSqliteDatabase").openNodeSqliteDatabase(name)),
}));

const ALICE = "alice@example.com";
const BOB = "bob@example.com";

function note(clientId: string, overrides: Partial<NewOutboxEntry> = {}): NewOutboxEntry {
  return { client_id: clientId, account_id: ALICE, text: `note ${clientId}`, captured_at: "2026-12-28T11:00:00.000Z", attempts: 0, next_at: 0, state: "queued", ...overrides };
}

afterEach(() => deleteNodeSqliteDatabases());

describe("the outbox's SQLite store", () => {
  it("keeps the notes, in the order saved, through the app closing and opening again", async () => {
    const first = await openOutboxDb();
    await first.add(note("b", { captured_at: "2026-12-28T12:00:00.000Z" }));
    await first.add(note("a", { captured_at: "2026-12-28T10:00:00.000Z" }));

    const reopened = await openOutboxDb();
    const entries = await reopened.list(ALICE);
    expect(entries.map((entry) => entry.client_id)).toEqual(["b", "a"]);
    expect(entries[0]).toEqual({ ...note("b", { captured_at: "2026-12-28T12:00:00.000Z" }), seq: 1 });
    expect(await reopened.count(ALICE)).toBe(2);
  });

  it("keeps one row per client_id: saving the same note twice changes nothing", async () => {
    const store = await openOutboxDb();
    await store.add(note("a"));
    await store.add(note("a", { text: "something else" }));

    const entries = await store.list(ALICE);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.text).toBe("note a");
  });

  it("changes only what sending changes, and leaves the rest", async () => {
    const store = await openOutboxDb();
    await store.add(note("a"));
    await store.update("a", { attempts: 3, next_at: 12_345 });
    await store.update("a", { state: "failed" });

    expect((await store.list(ALICE))[0]).toMatchObject({ text: "note a", attempts: 3, next_at: 12_345, state: "failed" });
  });

  it("says whether there was a row to remove", async () => {
    const store = await openOutboxDb();
    await store.add(note("a"));

    expect(await store.remove("a")).toBe(true);
    expect(await store.remove("a")).toBe(false);
    expect(await store.list(ALICE)).toEqual([]);
  });

  it("keeps each account's notes apart, and clears only the one signing out", async () => {
    const store = await openOutboxDb();
    await store.add(note("a"));
    await store.add(note("b", { account_id: BOB }));

    expect((await store.list(ALICE)).map((entry) => entry.client_id)).toEqual(["a"]);
    expect(await store.count(BOB)).toBe(1);

    await store.clearAccount(ALICE);
    expect(await store.count(ALICE)).toBe(0);
    expect((await store.list(BOB)).map((entry) => entry.client_id)).toEqual(["b"]);
  });

  it("records the table's layout as user_version 1, and opening again changes nothing", async () => {
    const store = await openOutboxDb();
    await store.add(note("a"));
    await openOutboxDb();

    const file = openNodeSqliteDatabase("outbox.db");
    expect(await file.getFirstAsync<{ user_version: number }>("PRAGMA user_version", [])).toEqual({ user_version: 1 });
    expect(await store.count(ALICE)).toBe(1);
  });

  it("refuses a state that isn't one", async () => {
    const store = await openOutboxDb();
    await expect(store.add({ ...note("a"), state: "sending" as "queued" })).rejects.toThrow(/CHECK constraint/);
  });
});
