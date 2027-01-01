import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { createMutex } from "@platform/core/utils/createMutex";
import { SHARED_INBOX_ERROR, SHARED_INBOX_MAX_FILES_PER_RUN, SHARED_INBOX_UNREADABLE_MAX_AGE_MS } from "../src/constants/sharedInbox";
import { clearSharedInbox, ensureSharedInboxOwner, importSharedInbox } from "../src/features/outbox/importSharedInbox";
import { memoryDropBox, memorySharedInbox, ownerFileOf, type MemoryDropBox } from "./support/memorySharedInbox";

const ACCOUNT = "a@example.com";
const OWNER = "owner-1";
const NOW = 1_800_000_000_000;

function id(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function file(n: number, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: 1, client_id: id(n), captured_at: "2026-12-30T10:00:00.000Z", ownerId: OWNER, text: `note ${n}`, ...overrides });
}

function setup(account: string | null = ACCOUNT) {
  const box: MemoryDropBox = memoryDropBox();
  box.ownerFile = ownerFileOf(OWNER, ACCOUNT);
  const rows = memoryOutboxRows();
  const store = memoryOutboxStore(rows);
  const reports: string[] = [];
  let currentAccount = account;
  let clock = NOW;
  const stuck = new Set<string>();
  const run = (storage = memorySharedInbox(box)) =>
    importSharedInbox({
      storage,
      store,
      saveLock: createMutex(),
      accountId: () => currentAccount,
      newOwnerId: () => "fresh-owner",
      now: () => clock,
      stuck,
      report: (code) => reports.push(code),
    });
  return {
    box,
    rows,
    store,
    reports,
    run,
    stuck,
    signOut: () => (currentAccount = null),
    signInAs: (next: string) => (currentAccount = next),
    advance: (ms: number) => (clock += ms),
  };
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
    box.ownerFile = null;
    box.files.set(`${id(1)}.json`, file(1));
    expect(await run()).toBe(0);
    expect(box.ownerFile).toBe(ownerFileOf("fresh-owner", ACCOUNT));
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
      // What a clear does, without waiting on the lock this run holds.
      await memorySharedInbox(box).deleteOwnerFile();
      await memorySharedInbox(box).clearInbox();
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
    expect(box.ownerFile).toBeNull();
    expect(box.files.size).toBe(0);
  });

  it("drops a note written after the owner id went, as the next sign-in finds it", async () => {
    const { box, rows, run } = setup();
    await clearSharedInbox(memorySharedInbox(box));
    // The extension wrote under the old id between the owner id's delete and the next sign-in's new one.
    box.files.set(`${id(1)}.json`, file(1));
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.ownerFile).toBe(ownerFileOf("fresh-owner", ACCOUNT));
    expect(box.files.size).toBe(0);
  });

  it("still clears the files when the owner id won't delete, and then says so", async () => {
    const { box } = setup();
    box.ownerUndeletable = true;
    box.files.set(`${id(1)}.json`, file(1));
    await expect(clearSharedInbox(memorySharedInbox(box))).rejects.toThrow("read-only");
    expect(box.files.size).toBe(0);
  });

  it("does nothing where there is no drop box", async () => {
    await expect(clearSharedInbox(null)).resolves.toBeUndefined();
  });
});

describe("one account's notes never reach the next", () => {
  it("makes a new owner id for another account even when the clear that should have deleted the old one failed", async () => {
    const { box, rows, run, signInAs } = setup();
    box.ownerUndeletable = true;
    box.files.set(`${id(1)}.json`, file(1, { text: "alice's note" }));
    // Alice leaves: the owner id won't delete (the files do).
    await expect(clearSharedInbox(memorySharedInbox(box))).rejects.toThrow();
    // The extension was still writing under her id, and a late file lands.
    box.files.set(`${id(2)}.json`, file(2, { text: "alice's late note" }));
    signInAs("b@example.com");
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.files.size).toBe(0);
    expect(box.ownerFile).toBe(ownerFileOf("fresh-owner", "b@example.com"));
  });

  it("makes a new owner id when the file belongs to another account, with the old notes dropped", async () => {
    const { box, rows, run, signInAs } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    signInAs("b@example.com");
    expect(await run()).toBe(0);
    expect(rows.rows.size).toBe(0);
    expect(box.ownerFile).toBe(ownerFileOf("fresh-owner", "b@example.com"));
  });

  it.each([["empty", ""], ["cut short", '{"ownerId":"owner-1","acc'], ["a bare id", OWNER], ["wrong shape", '{"ownerId":7}']])(
    "treats an owner id file that is %s as no id",
    async (_name, content) => {
      const { box, run } = setup();
      box.ownerFile = content;
      await run();
      expect(box.ownerFile).toBe(ownerFileOf("fresh-owner", ACCOUNT));
    },
  );

  it("makes the account's owner id at sign-in, and keeps it on the next", async () => {
    const { box } = setup();
    box.ownerFile = null;
    const ids = ["first", "second"];
    await ensureSharedInboxOwner(memorySharedInbox(box), ACCOUNT, () => ids.shift() ?? "none");
    await ensureSharedInboxOwner(memorySharedInbox(box), ACCOUNT, () => ids.shift() ?? "none");
    expect(box.ownerFile).toBe(ownerFileOf("first", ACCOUNT));
  });

  it("does nothing at sign-in where there is no drop box", async () => {
    await expect(ensureSharedInboxOwner(null, ACCOUNT, () => "x")).resolves.toBeUndefined();
  });
});

describe("files that stay behind", () => {
  it("imports the oldest first", async () => {
    const { box, rows, run } = setup();
    for (const [n, at] of [[1, 300], [2, 100], [3, 200]] as const) {
      box.files.set(`${id(n)}.json`, file(n));
      box.modified.set(`${id(n)}.json`, NOW - at);
    }
    // Undated files go last.
    box.files.set(`${id(4)}.json`, file(4));
    await run();
    expect([...rows.rows.keys()]).toEqual([id(1), id(3), id(2), id(4)]);
  });

  it("takes files that stayed behind in an earlier run after the others, so they can't keep new ones out", async () => {
    const { box, rows, run, stuck } = setup();
    const limit = SHARED_INBOX_MAX_FILES_PER_RUN;
    for (let n = 1; n <= limit; n += 1) {
      box.files.set(`${id(n)}.json`, file(n, { v: 2 }));
      box.modified.set(`${id(n)}.json`, NOW - 1000 - n);
    }
    await run();
    expect(stuck.size).toBe(limit);
    box.files.set(`${id(900)}.json`, file(900));
    box.modified.set(`${id(900)}.json`, NOW);
    expect(await run()).toBe(1);
    expect(rows.rows.has(id(900))).toBe(true);
    expect(box.files.size).toBe(limit);
  });

  it("forgets a file once it's gone", async () => {
    const { box, run, stuck } = setup();
    box.files.set(`${id(1)}.json`, file(1, { v: 2 }));
    await run();
    expect(stuck.has(`${id(1)}.json`)).toBe(true);
    box.files.clear();
    await run();
    expect(stuck.size).toBe(0);
  });

  it("never deletes a file on a failed read, however often it fails, until it is a fortnight old", async () => {
    const { box, run, advance, stuck } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.modified.set(`${id(1)}.json`, NOW);
    box.unreadable.add(`${id(1)}.json`);
    for (let attempt = 0; attempt < 5; attempt += 1) await run();
    expect(box.files.size).toBe(1);
    advance(SHARED_INBOX_UNREADABLE_MAX_AGE_MS - 1);
    await run();
    expect(box.files.size).toBe(1);
    expect(stuck.has(`${id(1)}.json`)).toBe(true);
  });

  it("gives up on a file the phone has never been able to read once it is over a fortnight old, reporting a code", async () => {
    const { box, run, advance, reports } = setup();
    box.files.set(`${id(1)}.json`, file(1, { text: "secret words" }));
    box.modified.set(`${id(1)}.json`, NOW);
    box.unreadable.add(`${id(1)}.json`);
    advance(SHARED_INBOX_UNREADABLE_MAX_AGE_MS + 1);
    await run();
    expect(box.files.size).toBe(0);
    expect(reports).toEqual([SHARED_INBOX_ERROR.READ_EXPIRED]);
  });

  it("keeps an unreadable file the phone can't date, whatever its age", async () => {
    const { box, run, advance } = setup();
    box.files.set(`${id(1)}.json`, file(1));
    box.unreadable.add(`${id(1)}.json`);
    advance(SHARED_INBOX_UNREADABLE_MAX_AGE_MS * 10);
    await run();
    expect(box.files.size).toBe(1);
  });

  it("keeps an old file of an unknown version, since a newer app can read it", async () => {
    const { box, run, advance } = setup();
    box.files.set(`${id(1)}.json`, file(1, { v: 2 }));
    box.modified.set(`${id(1)}.json`, NOW);
    advance(SHARED_INBOX_UNREADABLE_MAX_AGE_MS * 10);
    await run();
    expect(box.files.size).toBe(1);
  });
});
