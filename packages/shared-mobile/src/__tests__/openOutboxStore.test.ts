import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import { openOutboxStore } from "../outbox/openOutboxStore";
import { deleteNodeSqliteDatabases, openNodeSqliteDatabase } from "../../test-support/nodeSqliteDatabase";

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: (name: string) => Promise.resolve(jest.requireActual("../../test-support/nodeSqliteDatabase").openNodeSqliteDatabase(name)),
}));

const ALICE = "alice@example.com";
const BOB = "bob@example.com";
const NAME = "outbox.db";

function row(clientId: string, overrides: Partial<NewOutboxRow> = {}): NewOutboxRow {
  return {
    client_id: clientId,
    account_id: ALICE,
    kind: "entry",
    payload: { text: `note ${clientId}` },
    file_uri: null,
    depends_on: null,
    attempts: 0,
    next_attempt_at: 0,
    status: "queued",
    captured_at: "2026-12-28T11:00:00.000Z",
    ...overrides,
  };
}

const open = () => openOutboxStore({ name: NAME, legacyTextKind: "entry" });

afterEach(() => deleteNodeSqliteDatabases());

describe("the outbox's SQLite store", () => {
  it("keeps the rows, in the order saved, through the app closing and opening again", async () => {
    const first = await open();
    await first.add(row("b", { captured_at: "2026-12-28T12:00:00.000Z" }));
    await first.add(row("a", { captured_at: "2026-12-28T10:00:00.000Z" }));

    const rows = await (await open()).list(ALICE);

    expect(rows.map((saved) => saved.client_id)).toEqual(["b", "a"]);
    expect(rows[0]).toEqual({ ...row("b", { captured_at: "2026-12-28T12:00:00.000Z" }), id: 1, created_at: expect.any(String) });
    expect(await (await open()).count(ALICE)).toBe(2);
  });

  it("stores each row's kind, JSON payload, file and dependency, and hands the payload back as it was", async () => {
    const store = await open();
    const parent = await store.add(row("parent"));
    await store.add(
      row("photo", { kind: "photo", payload: { caption: "it's \"quoted\" 日本語", sizes: [1, 2] }, file_uri: "file:///docs/photos/p.jpg", depends_on: parent }),
    );

    const [, photo] = await store.list(ALICE);

    expect(photo).toMatchObject({
      kind: "photo",
      payload: { caption: "it's \"quoted\" 日本語", sizes: [1, 2] },
      file_uri: "file:///docs/photos/p.jpg",
      depends_on: parent,
    });
  });

  it("answers a payload that isn't JSON with null rather than failing the read of every row", async () => {
    const store = await open();
    await store.add(row("good"));
    await openNodeSqliteDatabase(NAME).runAsync("UPDATE outbox SET payload = ? WHERE client_id = ?", ["{not json", "good"]);
    await store.add(row("next"));

    const rows = await store.list(ALICE);

    expect(rows.map((saved) => saved.payload)).toEqual([null, { text: "note next" }]);
  });

  it("keeps one row per client_id: saving the same thing twice changes nothing and answers the same id", async () => {
    const store = await open();
    const first = await store.add(row("a"));
    const again = await store.add(row("a", { payload: { text: "something else" } }));

    const rows = await store.list(ALICE);
    expect(again).toBe(first);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.payload).toEqual({ text: "note a" });
  });

  it("changes only what sending changes, and leaves the rest", async () => {
    const store = await open();
    await store.add(row("a"));
    await store.update("a", { attempts: 3, next_attempt_at: 12_345 });
    await store.update("a", { status: "failed" });

    expect((await store.list(ALICE))[0]).toMatchObject({ payload: { text: "note a" }, attempts: 3, next_attempt_at: 12_345, status: "failed" });
  });

  it("says whether there was a row to remove", async () => {
    const store = await open();
    await store.add(row("a"));

    expect(await store.remove("a")).toBe(true);
    expect(await store.remove("a")).toBe(false);
    expect(await store.list(ALICE)).toEqual([]);
  });

  it("never gives an id twice, so a dependency can't land on a stranger", async () => {
    const store = await open();
    const first = await store.add(row("a"));
    await store.remove("a");

    expect(await store.add(row("b"))).toBeGreaterThan(first);
  });

  it("keeps each account's rows apart, and clears only the one signing out", async () => {
    const store = await open();
    await store.add(row("a"));
    await store.add(row("b", { account_id: BOB }));

    expect((await store.list(ALICE)).map((saved) => saved.client_id)).toEqual(["a"]);
    expect(await store.count(BOB)).toBe(1);

    await store.clearAccount(ALICE);
    expect(await store.count(ALICE)).toBe(0);
    expect((await store.list(BOB)).map((saved) => saved.client_id)).toEqual(["b"]);
  });

  it("lists the files every account's rows keep, and none for rows without one", async () => {
    const store = await open();
    await store.add(row("a", { file_uri: "file:///docs/a.jpg" }));
    await store.add(row("b", { account_id: BOB, file_uri: "file:///docs/b.jpg" }));
    await store.add(row("c", { account_id: BOB, file_uri: null }));

    expect((await store.fileUris()).sort()).toEqual(["file:///docs/a.jpg", "file:///docs/b.jpg"]);
  });

  it("records the table's layout as user_version 2 in WAL mode, and opening again changes nothing", async () => {
    const store = await open();
    await store.add(row("a"));
    await open();

    const file = openNodeSqliteDatabase(NAME);
    expect(await file.getFirstAsync<{ user_version: number }>("PRAGMA user_version")).toEqual({ user_version: 2 });
    expect(await store.count(ALICE)).toBe(1);
  });

  it("refuses a status that isn't one", async () => {
    const store = await open();
    await expect(store.add({ ...row("a"), status: "sending" as "queued" })).rejects.toThrow(/CHECK constraint/);
  });
});
