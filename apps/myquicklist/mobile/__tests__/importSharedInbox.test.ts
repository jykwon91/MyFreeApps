import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { createMutex } from "@platform/core/utils/createMutex";
import { SHARED_INBOX_ERROR, SHARED_INBOX_MAX_FILES_PER_RUN } from "../src/constants/sharedInbox";
import { clearSharedInbox, importSharedInbox } from "../src/features/outbox/importSharedInbox";
import { memoryDropBox, memorySharedInbox, type MemoryDropBox } from "./support/memorySharedInbox";

const ACCOUNT = "a@example.com";
const OWNER = "owner-1";

function id(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function file(n: number, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: 1, client_id: id(n), captured_at: "2026-12-30T10:00:00.000Z", ownerId: OWNER, text: `note ${n}`, ...overrides });
}

function setup(account: string | null = ACCOUNT) {
  const box: MemoryDropBox = memoryDropBox();
  box.ownerId = OWNER;
  const rows = memoryOutboxRows();
  const store = memoryOutboxStore(rows);
  const reports: string[] = [];
  let currentAccount = account;
  const run = (storage = memorySharedInbox(box)) =>
    importSharedInbox({
      storage,
      store,
      saveLock: createMutex(),
      accountId: () => currentAccount,
      newOwnerId: () => "fresh-owner",
      report: (code) => reports.push(code),
    });
  return { box, rows, store, reports, run, signOut: () => (currentAccount = null) };
}

describe("importSharedInbox", () => {
  it("stores each note as the signed-in account's queued note, then deletes its file", async () => {
    const { box, rows, run } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.files.set(`${id(2)}.json`, file(2));
    expect(await run()).toBe(2);
    expect([...rows.rows.values()].map((row) => [row.client_id, row.account_id, row.payload, row.captured_at, row.status, row.attempts])).toEqual([
      [id(1), ACCOUNT, { text: "note 1" }, "2026-12-30T10:00:00.000Z", OUTBOX_STATUS.QUEUED, 0],
      [id(2), ACCOUNT, { text: "note 2" }, "2026-12-30T10:00:00.000Z", OUTBOX_STATUS.QUEUED, 0],
    ]);
    expect(box.files.size).toBe(0);
  });

  it("deletes a file only after its note is stored", async () => {
    const { box, rows, run } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    await run();
    expect(rows.writes).toEqual([`add ${id(1)}`]);
    expect(box.log).toEqual([`remove ${id(1)}.json`]);
  });

  it("loses nothing and doubles nothing when the app dies between the store and the delete", async () => {
    const { box, rows, run, reports } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.undeletable.add(`${id(1)}.json`);
    await run();
    // The note is stored; its file is still there.
    expect(rows.rows.size).toBe(1);
    expect(box.files.size).toBe(1);
    expect(reports).toEqual([SHARED_INBOX_ERROR.DELETE_FAILED]);
    box.undeletable.clear();
    await run();
    expect(rows.rows.size).toBe(1);
    expect(box.files.size).toBe(0);
  });

  it("imports a client_id the outbox already has once", async () => {
    const { box, rows, run } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    await run();
    box.files.set(`${id(1)}.json`, file(1, { text: "a second copy" }));
    await run();
    expect([...rows.rows.values()].map((row) => row.payload)).toEqual([{ text: "note 1" }]);
    expect(box.files.size).toBe(0);
  });

  it("leaves every file and imports nothing while signed out", async () => {
    const { box, rows, run } = setup(null);
    box.files.set(`${id(1)}.json`, file(1));
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.files.size).toBe(1);
    expect(box.log).toEqual([]);
  });

  it("does nothing where the phone has no drop box", async () => {
    const { rows, run } = setup();
    expect(await run(null as never)).toBe(0);
    expect(rows.rows.size).toBe(0);
  });

  it("drops a note written under another owner id, text unreported", async () => {
    const { box, rows, run, reports } = setup();
    box.files.set(`${id(1)}.json`, file(1, { ownerId: "someone-else" }));
    box.files.set(`${id(2)}.json`, file(2));
    expect(await run()).toBe(1);
    expect([...rows.rows.keys()]).toEqual([id(2)]);
    expect(box.files.size).toBe(0);
    expect(reports).toEqual([SHARED_INBOX_ERROR.WRONG_OWNER]);
  });

  it("makes an owner id when there is none, and drops what was written before it", async () => {
    const { box, rows, run } = setup();
    box.ownerId = null;
    box.files.set(`${id(1)}.json`, file(1));
    expect(await run()).toBe(0);
    expect(box.ownerId).toBe("fresh-owner");
    expect(rows.rows.size).toBe(0);
    expect(box.files.size).toBe(0);
  });

  it("leaves the files and imports nothing when the outbox is full, and takes them once there is room", async () => {
    const { box, rows, store, run } = setup();
    for (let n = 1000; n < 1000 + OUTBOX_LIMIT; n += 1) {
      await store.add(newEntryRow(ACCOUNT, id(n), "x", "2026-12-30T09:00:00.000Z"));
    }
    box.files.set(`${id(1)}.json`, file(1));
    box.files.set(`${id(2)}.json`, file(2));
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(OUTBOX_LIMIT);
    expect(box.files.size).toBe(2);
    await store.remove(id(1000));
    expect(await run()).toBe(1);
    expect(box.files.size).toBe(1);
  });

  it("leaves a file of an unknown version and reports only a code", async () => {
    const { box, rows, run, reports } = setup();
    box.files.set(`${id(1)}.json`, file(1, { v: 2, text: "secret words" }));
    box.files.set(`${id(2)}.json`, file(2));
    expect(await run()).toBe(1);
    expect(box.files.has(`${id(1)}.json`)).toBe(true);
    expect(rows.rows.has(id(1))).toBe(false);
    expect(reports).toEqual([SHARED_INBOX_ERROR.UNKNOWN_VERSION]);
    expect(JSON.stringify(reports)).not.toContain("secret");
  });

  it("tries a file the phone can't read again later and never deletes it", async () => {
    const { box, rows, run, reports } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.unreadable.add(`${id(1)}.json`);
    expect(await run()).toBe(0);
    expect(box.files.size).toBe(1);
    expect(reports).toEqual([SHARED_INBOX_ERROR.READ_FAILED]);
    box.unreadable.clear();
    expect(await run()).toBe(1);
    expect(rows.rows.size).toBe(1);
    expect(box.files.size).toBe(0);
  });

  it("deletes files that can never be imported, and only reports their code", async () => {
    const { box, rows, run, reports } = setup();
    box.files.set("a.json", "{broken");
    box.files.set("b.json", file(2, { text: "   " }));
    box.files.set("c.json", file(3, { client_id: "nope" }));
    box.files.set("d.json", "x".repeat(100_000));
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.files.size).toBe(0);
    expect(reports).toEqual([
      SHARED_INBOX_ERROR.UNREADABLE_JSON,
      SHARED_INBOX_ERROR.EMPTY,
      SHARED_INBOX_ERROR.BAD_CLIENT_ID,
      SHARED_INBOX_ERROR.FILE_TOO_LARGE,
    ]);
  });

  it("strips control characters from the stored text", async () => {
    const { box, rows, run } = setup();
    box.files.set(`${id(1)}.json`, file(1, { text: "mi\u0000lk\n" }));
    await run();
    expect(rows.rows.get(id(1))?.payload).toEqual({ text: "milk\n" });
  });

  it("ignores files that aren't note files, and the half-written ones the extension still owns", async () => {
    const { box, run } = setup();
    box.files.set(".DS_Store", "x");
    box.files.set(`${id(1)}.json.partial`, file(1));
    expect(await run()).toBe(0);
    expect(box.files.size).toBe(2);
  });

  it("looks at only so many files in one run", async () => {
    const { box, rows, run } = setup();
    for (let n = 1; n <= SHARED_INBOX_MAX_FILES_PER_RUN + 5; n += 1) box.files.set(`${id(n)}.json`, file(n));
    expect(await run()).toBe(SHARED_INBOX_MAX_FILES_PER_RUN);
    expect(rows.rows.size).toBe(SHARED_INBOX_MAX_FILES_PER_RUN);
    expect(box.files.size).toBe(5);
  });

  it("stores nothing for an account that signed out part way through", async () => {
    const { box, rows, run, signOut, store } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.files.set(`${id(2)}.json`, file(2));
    const add = store.add;
    store.add = async (entry) => {
      const added = await add(entry);
      signOut();
      return added;
    };
    expect(await run()).toBe(1);
    expect(rows.rows.size).toBe(1);
    expect(box.files.has(`${id(2)}.json`)).toBe(true);
  });

  it("stores nothing once a clear has taken the owner id mid-run", async () => {
    const { box, rows, run, store } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.files.set(`${id(2)}.json`, file(2));
    const add = store.add;
    store.add = async (entry) => {
      const added = await add(entry);
      await clearSharedInbox(memorySharedInbox(box));
      return added;
    };
    expect(await run()).toBe(1);
    expect(rows.rows.size).toBe(1);
    expect(box.files.size).toBe(0);
  });
});

describe("clearSharedInbox", () => {
  it("deletes the owner id before any file, so a note written during the clear is dropped, not adopted", async () => {
    const { box } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    await clearSharedInbox(memorySharedInbox(box));
    expect(box.log).toEqual(["delete owner", "clear files"]);
    expect(box.ownerId).toBeNull();
    expect(box.files.size).toBe(0);
  });

  it("drops a note written after the owner id went, as the next sign-in finds it", async () => {
    const { box, rows, run } = setup();
    await clearSharedInbox(memorySharedInbox(box));
    // The extension wrote under the old id between the owner id's delete and the next sign-in's new one.
    box.files.set(`${id(1)}.json`, file(1));
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.ownerId).toBe("fresh-owner");
    expect(box.files.size).toBe(0);
  });

  it("does nothing where there is no drop box", async () => {
    await expect(clearSharedInbox(null)).resolves.toBeUndefined();
  });
});
