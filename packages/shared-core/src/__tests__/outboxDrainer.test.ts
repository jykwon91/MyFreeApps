import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OUTBOX_MAX_BACKOFF_MS } from "../constants/outbox";
import { createOutboxDrainer } from "../outbox/createOutboxDrainer";
import type { NewOutboxRow } from "../types/outbox/new-outbox-row";
import type { OutboxDrainer } from "../types/outbox/outbox-drainer";
import type { OutboxRow } from "../types/outbox/outbox-row";
import type { SendOutcome } from "../types/outbox/send-outcome";
import { createMutex } from "../utils/createMutex";
import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "./support/memoryOutboxStore";

const ALICE = "alice@example.com";
const BOB = "bob@example.com";
const KIND = "entry";
const START = Date.parse("2026-12-28T12:00:00Z");

type Outcome = SendOutcome<string>;
type Answer = Outcome | Promise<Outcome> | (() => Promise<Outcome>);

const sentOf = (row: OutboxRow): Outcome => ({ kind: "sent", result: `saved-${row.client_id}` });
const RETRY: Outcome = { kind: "retry", retryAfterMs: null };

function note(clientId: string, overrides: Partial<NewOutboxRow> = {}): NewOutboxRow {
  return {
    client_id: clientId,
    account_id: ALICE,
    kind: KIND,
    payload: { text: `note ${clientId}` },
    file_uri: null,
    depends_on: null,
    captured_at: "2026-12-28T11:00:00.000Z",
    attempts: 0,
    next_attempt_at: 0,
    status: "queued",
    ...overrides,
  };
}

interface Harness {
  data: MemoryOutboxRows;
  drainer: OutboxDrainer;
  /** client_ids in the order they were sent, one per attempt. */
  sends: string[];
  saved: string[];
  /** What the next sends answer, in order; once used up, every send gets through. */
  answers: Answer[];
  setAccount: (accountId: string | null) => void;
  setOnline: (isOnline: boolean) => void;
  held: Set<string>;
  maxInFlight: () => number;
  /** Answers every send by what's sent, instead of the queued answers. */
  sendWith: (answer: (row: OutboxRow) => Outcome) => void;
}

function harness(data: MemoryOutboxRows = memoryOutboxRows(), random = 0): Harness {
  let account: string | null = ALICE;
  let online = true;
  let inFlight = 0;
  let peak = 0;
  const sends: string[] = [];
  const saved: string[] = [];
  const answers: Answer[] = [];
  const held = new Set<string>();
  let answerFor: ((row: OutboxRow) => Outcome) | null = null;
  const drainer = createOutboxDrainer({
    store: memoryOutboxStore(data),
    senders: {
      [KIND]: async (row) => {
        sends.push(row.client_id);
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        try {
          if (answerFor !== null) return answerFor(row);
          const next = answers.shift();
          if (next === undefined) return sentOf(row);
          return await (typeof next === "function" ? next() : next);
        } finally {
          inFlight -= 1;
        }
      },
    },
    exclusive: createMutex(),
    accountId: () => account,
    isOnline: () => online,
    isHeld: (clientId) => held.has(clientId),
    now: Date.now,
    random: () => random,
    onChange: () => undefined,
    onStoreError: () => undefined,
    onSent: (_row, result) => saved.push(result),
  });
  return {
    data,
    drainer,
    sends,
    saved,
    answers,
    held,
    setAccount: (accountId) => {
      account = accountId;
    },
    setOnline: (isOnline) => {
      online = isOnline;
    },
    maxInFlight: () => peak,
    sendWith: (answer) => {
      answerFor = answer;
    },
  };
}

async function seed(data: MemoryOutboxRows, ...rows: NewOutboxRow[]): Promise<void> {
  const store = memoryOutboxStore(data);
  for (const row of rows) await store.add(row);
}

const rowOf = (data: MemoryOutboxRows, clientId: string) => data.rows.get(clientId);

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the outbox drainer", () => {
  it("sends oldest first, one at a time, and drops each row once the server has it", async () => {
    const data = memoryOutboxRows();
    // Saved in this order, whatever their capture times say.
    await seed(data, note("a", { captured_at: "2026-12-28T11:30:00.000Z" }), note("b", { captured_at: "2026-12-28T11:00:00.000Z" }), note("c"));
    const h = harness(data);

    await h.drainer.drain();

    expect(h.sends).toEqual(["a", "b", "c"]);
    expect(h.saved).toEqual(["saved-a", "saved-b", "saved-c"]);
    expect(data.rows.size).toBe(0);
    expect(h.maxInFlight()).toBe(1);
  });

  it.each([
    ["no answer (offline, timed out)", RETRY],
    ["a server error", RETRY],
    ["408", RETRY],
  ])("waits 2 s and keeps the row queued after %s, then sends it again as the same note", async (_case, answer) => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push(answer);

    await h.drainer.drain();
    // The row behind it doesn't wait for it.
    expect(h.sends).toEqual(["a", "b"]);
    // random 0 gives the bottom of the jitter: half the 2 s step.
    expect(rowOf(data, "a")).toMatchObject({ status: "queued", attempts: 1, next_attempt_at: START + 1_000 });

    // Nothing is sent again before the wait is over, however often it's asked.
    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(999);
    expect(h.sends).toEqual(["a", "b"]);

    await vi.advanceTimersByTimeAsync(1);
    expect(h.sends).toEqual(["a", "b", "a"]);
    expect(data.rows.size).toBe(0);
  });

  it("lets later rows go past one the server keeps failing, whose own waits double to 5 minutes", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("bad"));
    const h = harness(data, 0.5);
    // "bad" always gets a 500; anything else gets through.
    h.answers.length = 0;
    const failBad = (row: OutboxRow): Outcome => (row.client_id === "bad" ? RETRY : sentOf(row));
    h.sendWith(failBad);

    await h.drainer.drain();
    await memoryOutboxStore(data).add(note("good"));
    await h.drainer.drain();
    expect(h.sends).toEqual(["bad", "good"]);
    expect([...data.rows.keys()]).toEqual(["bad"]);

    const waits: number[] = [];
    for (let failure = 1; failure < 10; failure += 1) {
      const wait = (rowOf(data, "bad")?.next_attempt_at ?? 0) - Date.now();
      waits.push(wait);
      await vi.advanceTimersByTimeAsync(wait);
      // The wake-up's send settles a few promises later.
      while ((rowOf(data, "bad")?.next_attempt_at ?? 0) <= Date.now()) await vi.advanceTimersByTimeAsync(0);
    }
    // Three quarters (the jitter at 0.5) of 2, 4, 8 ... s as the failures mount, up to the 5 minute cap.
    expect(waits.slice(0, 4)).toEqual([1_500, 3_000, 6_000, 12_000]);
    expect(waits.slice(6)).toEqual([96_000, 192_000, 225_000]);
    expect(rowOf(data, "bad")?.attempts).toBe(10);
    expect(rowOf(data, "bad")?.status).toBe("queued");
  });

  it("counts a send that throws as one that didn't get through", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push(() => Promise.reject(new Error("socket closed")));

    await h.drainer.drain();

    expect(rowOf(data, "a")).toMatchObject({ status: "queued", attempts: 1 });
  });

  it("waits as long as a 429's Retry-After asks", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push({ kind: "retry", retryAfterMs: 30_000 });

    await h.drainer.drain();
    expect(rowOf(data, "a")).toMatchObject({ attempts: 1, next_attempt_at: START + 30_000 });

    await vi.advanceTimersByTimeAsync(29_999);
    expect(h.sends).toEqual(["a"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.sends).toEqual(["a", "a"]);
  });

  it("waits an hour at most, whatever Retry-After says", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push({ kind: "retry", retryAfterMs: 86_400_000 });

    await h.drainer.drain();
    expect(rowOf(data, "a")?.next_attempt_at).toBe(START + 3_600_000);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(h.sends).toEqual(["a", "a"]);
  });

  it("sends a row at once when the clock has gone back past its wait, rather than leaving it stuck", async () => {
    const data = memoryOutboxRows();
    // Set to wait until a time far beyond any wait the outbox sets: the clock was later when it was set.
    await seed(data, note("a", { attempts: 3, next_attempt_at: START + 10 * 86_400_000 }));
    const h = harness(data);

    await h.drainer.drain();
    expect(h.sends).toEqual(["a"]);
  });

  it("leaves no waiver behind after a reconnect that found nothing to send", async () => {
    const data = memoryOutboxRows();
    const h = harness(data);
    await h.drainer.drain({ isReconnect: true });

    await seed(data, note("a"));
    h.answers.push(RETRY);
    await h.drainer.drain();
    expect(h.sends).toEqual(["a"]);
    // A plain drain respects the wait.
    await h.drainer.drain();
    expect(h.sends).toEqual(["a"]);
  });

  it("sends each note once on a reconnect, however many fail", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a", { next_attempt_at: START + 60_000 }), note("b", { next_attempt_at: START + 60_000 }));
    const h = harness(data);
    h.answers.push(RETRY, RETRY);

    await h.drainer.drain({ isReconnect: true });
    expect(h.sends).toEqual(["a", "b"]);
  });

  it("backs off longer each time, jittered, never past 5 minutes", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data, 0.5);
    const waits: number[] = [];
    for (let attempt = 0; attempt < 10; attempt += 1) h.answers.push(RETRY);
    await h.drainer.drain();
    // Each wake-up sends again, which fails again, until the answers run out and it gets through.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const wait = (rowOf(data, "a")?.next_attempt_at ?? 0) - Date.now();
      waits.push(wait);
      await vi.advanceTimersByTimeAsync(wait);
    }
    expect(data.rows.size).toBe(0);
    // 0.5 of the jitter: three quarters of each step (2 s, 4 s, 8 s ... 5 min).
    expect(waits.slice(0, 4)).toEqual([1_500, 3_000, 6_000, 12_000]);
    expect(waits[waits.length - 1]).toBe(OUTBOX_MAX_BACKOFF_MS * 0.75);
    expect(Math.max(...waits)).toBeLessThanOrEqual(OUTBOX_MAX_BACKOFF_MS);
    // Every try was the same note, so the server can only ever keep one.
    expect(new Set(h.sends)).toEqual(new Set(["a"]));
  });

  it("stops on 401 with the row kept, and goes again only once signed back in", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push({ kind: "pause" });

    await h.drainer.drain();
    expect(h.drainer.isPaused()).toBe(true);
    expect(rowOf(data, "a")).toMatchObject({ status: "queued", attempts: 0 });

    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS);
    expect(h.sends).toEqual(["a"]);

    h.drainer.resume();
    await h.drainer.drain();
    expect(h.sends).toEqual(["a", "a", "b"]);
    expect(data.rows.size).toBe(0);
  });

  it("marks a row any other refusal turned away as failed, never sends it again on its own, and goes on with the rest", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push({ kind: "poison" });

    await h.drainer.drain();
    expect(rowOf(data, "a")).toMatchObject({ status: "failed" });
    expect(h.sends).toEqual(["a", "b"]);

    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS * 2);
    expect(h.sends).toEqual(["a", "b"]);
    // Kept, words and all, for the owner to try again, copy or delete.
    expect(rowOf(data, "a")?.payload).toEqual({ text: "note a" });
  });

  it("runs one send at a time however many drains are asked for, folding the extra ones into the run", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    let answer: (outcome: Outcome) => void = () => undefined;
    h.answers.push(() => new Promise((resolve) => (answer = resolve)));

    const first = h.drainer.drain();
    const second = h.drainer.drain();
    const third = h.drainer.drain();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.drainer.isDraining()).toBe(true);
    expect(h.drainer.sendingId()).toBe("a");
    // A row saved while one is on its way goes after it, in the same run.
    await memoryOutboxStore(data).add(note("b"));
    answer({ kind: "sent", result: "saved-a" });
    await Promise.all([first, second, third]);

    expect(h.sends).toEqual(["a", "b"]);
    expect(h.maxInFlight()).toBe(1);
    expect(h.drainer.isDraining()).toBe(false);
  });

  it("picks up after the app was closed mid-send: the rows are still there, in order, and the one in flight goes again as the same note", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const before = harness(data);
    // The app dies with "a" on its way: whether or not the server got it, no answer came back.
    before.answers.push(() => new Promise<Outcome>(() => undefined));
    void before.drainer.drain();
    await vi.advanceTimersByTimeAsync(0);
    expect(before.sends).toEqual(["a"]);

    // Reopened: a new store over the same rows, a new drainer.
    const after = harness(data);
    await after.drainer.drain();

    expect(after.sends).toEqual(["a", "b"]);
    expect(data.rows.size).toBe(0);
  });

  it("only ever sends the signed-in account's rows", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b", { account_id: BOB }), note("c"));
    const h = harness(data);

    await h.drainer.drain();
    expect(h.sends).toEqual(["a", "c"]);
    expect([...data.rows.keys()]).toEqual(["b"]);

    h.setAccount(null);
    await h.drainer.drain();
    expect(h.sends).toEqual(["a", "c"]);

    h.setAccount(BOB);
    await h.drainer.drain();
    expect(h.sends).toEqual(["a", "c", "b"]);
  });

  it("leaves a row alone when the account changed while it was on its way", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push(() => {
      h.setAccount(BOB);
      return Promise.resolve(RETRY);
    });

    await h.drainer.drain();

    expect(h.sends).toEqual(["a"]);
    expect(rowOf(data, "a")).toMatchObject({ attempts: 0, status: "queued" });
  });

  it("sends nothing while the phone is offline, and sends at once when the network comes back, wait or no wait", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push(RETRY, RETRY, RETRY);
    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(h.sends).toHaveLength(3);
    const waitingUntil = rowOf(data, "a")?.next_attempt_at ?? 0;
    expect(waitingUntil).toBeGreaterThan(Date.now());

    h.setOnline(false);
    await h.drainer.drain();
    expect(h.sends).toHaveLength(3);

    h.setOnline(true);
    await h.drainer.drain({ isReconnect: true });
    expect(h.sends).toHaveLength(4);
    expect(data.rows.size).toBe(0);
  });

  it("skips a row held for its delete's Undo, and sends it once let go", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.held.add("a");

    await h.drainer.drain();
    expect(h.sends).toEqual(["b"]);

    h.held.delete("a");
    await h.drainer.drain();
    expect(h.sends).toEqual(["b", "a"]);
  });

  it("comes back, backing off, when the store fails under it, and never drops the row", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const store = memoryOutboxStore(data);
    let isBroken = true;
    let listCalls = 0;
    const errors: unknown[] = [];
    const sends: string[] = [];
    const drainer = createOutboxDrainer({
      store: {
        ...store,
        list: (accountId) => {
          listCalls += 1;
          return isBroken ? Promise.reject(new Error("disk I/O")) : store.list(accountId);
        },
      },
      senders: {
        [KIND]: async (row) => {
          sends.push(row.client_id);
          return sentOf(row);
        },
      },
      exclusive: createMutex(),
      accountId: () => ALICE,
      isOnline: () => true,
      isHeld: () => false,
      now: Date.now,
      random: () => 0,
      onChange: () => undefined,
      onStoreError: (error) => errors.push(error),
      onSent: () => undefined,
    });

    await expect(drainer.drain()).resolves.toBeUndefined();
    expect(errors).toHaveLength(1);
    expect(sends).toEqual([]);

    // Still failing: it comes back after 1 s, then 2 s, then 4 s (random 0, half of each step), reporting the streak once.
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(errors).toHaveLength(1);
    const listsBefore = listCalls;
    await vi.advanceTimersByTimeAsync(1);
    expect(listCalls).toBe(listsBefore + 1);

    isBroken = false;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(sends).toEqual(["a"]);
    expect(data.rows.size).toBe(0);
  });

  it("stops for good, wake-up and all", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push(RETRY);
    await h.drainer.drain();
    h.drainer.stop();

    await vi.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS);
    await h.drainer.drain();
    expect(h.sends).toEqual(["a"]);
  });
});

describe("the outbox drainer with several kinds and dependencies", () => {
  function kindHarness(data: MemoryOutboxRows, kinds: string[]) {
    const sends: string[] = [];
    const answers = new Map<string, Outcome>();
    const sent: { kind: string; result: string }[] = [];
    const drainer = createOutboxDrainer({
      store: memoryOutboxStore(data),
      senders: Object.fromEntries(
        kinds.map((kind) => [
          kind,
          async (row: OutboxRow): Promise<Outcome> => {
            sends.push(`${kind}:${row.client_id}`);
            return answers.get(row.client_id) ?? { kind: "sent", result: `saved-${row.client_id}` };
          },
        ]),
      ),
      exclusive: createMutex(),
      accountId: () => ALICE,
      isOnline: () => true,
      isHeld: () => false,
      now: Date.now,
      random: () => 0,
      onChange: () => undefined,
      onStoreError: () => undefined,
      onSent: (row, result) => sent.push({ kind: row.kind, result }),
    });
    return { drainer, sends, answers, sent };
  }

  it("sends each row with the sender for its kind", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a", { kind: "entry" }), note("b", { kind: "photo" }), note("c", { kind: "entry" }));
    const h = kindHarness(data, ["entry", "photo"]);

    await h.drainer.drain();

    expect(h.sends).toEqual(["entry:a", "photo:b", "entry:c"]);
    expect(h.sent).toEqual([
      { kind: "entry", result: "saved-a" },
      { kind: "photo", result: "saved-b" },
      { kind: "entry", result: "saved-c" },
    ]);
  });

  it("leaves a row whose kind has no sender alone, neither sent nor failed, and goes on past it", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a", { kind: "from-a-newer-build" }), note("b"));
    const h = kindHarness(data, ["entry"]);

    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS);

    expect(h.sends).toEqual(["entry:b"]);
    expect(rowOf(data, "a")).toMatchObject({ status: "queued", attempts: 0 });
  });

  it("doesn't mistake an inherited property of the senders for a kind", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a", { kind: "toString" }));
    const h = kindHarness(data, ["entry"]);

    await h.drainer.drain();

    expect(h.sends).toEqual([]);
    expect(rowOf(data, "a")).toMatchObject({ status: "queued", attempts: 0 });
  });

  it("holds a row back while the row it depends on is in the outbox, even when it was saved first and is due", async () => {
    const data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    // The child was saved before the parent it points at (ids 1 and 2): dependency, not saving order, decides.
    await store.add(note("child", { kind: "photo", depends_on: 2 }));
    const parentId = await store.add(note("parent"));
    expect(parentId).toBe(2);
    const h = kindHarness(data, ["entry", "photo"]);

    await h.drainer.drain();

    expect(h.sends).toEqual(["entry:parent", "photo:child"]);
  });

  it("keeps a child waiting while its parent backs off, and sends it the moment the parent gets through", async () => {
    const data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    const parentId = await store.add(note("parent"));
    await store.add(note("child", { kind: "photo", depends_on: parentId }));
    await store.add(note("other"));
    const h = kindHarness(data, ["entry", "photo"]);
    h.answers.set("parent", { kind: "retry", retryAfterMs: null });

    await h.drainer.drain();
    // The unrelated row goes past the parent; the child doesn't.
    expect(h.sends).toEqual(["entry:parent", "entry:other"]);
    expect(rowOf(data, "child")).toMatchObject({ attempts: 0, status: "queued" });

    h.answers.delete("parent");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.sends).toEqual(["entry:parent", "entry:other", "entry:parent", "photo:child"]);
    expect(data.rows.size).toBe(0);
  });

  it("keeps a child waiting behind a parent the server refused, until the owner deals with the parent", async () => {
    const data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    const parentId = await store.add(note("parent"));
    await store.add(note("child", { kind: "photo", depends_on: parentId }));
    const h = kindHarness(data, ["entry", "photo"]);
    h.answers.set("parent", { kind: "poison" });

    await h.drainer.drain();
    await vi.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS * 2);
    expect(rowOf(data, "parent")?.status).toBe("failed");
    expect(h.sends).toEqual(["entry:parent"]);
    expect(rowOf(data, "child")).toMatchObject({ status: "queued", attempts: 0 });

    // Deleted by the owner: the child no longer waits for anything.
    await store.remove("parent");
    await h.drainer.drain();
    expect(h.sends).toEqual(["entry:parent", "photo:child"]);
  });

  it("sends a row whose parent is already gone", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("child", { kind: "photo", depends_on: 99 }));
    const h = kindHarness(data, ["entry", "photo"]);

    await h.drainer.drain();

    expect(h.sends).toEqual(["photo:child"]);
  });

  it("keeps a child behind a parent held for its Undo", async () => {
    const data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    const parentId = await store.add(note("parent"));
    await store.add(note("child", { kind: "photo", depends_on: parentId }));
    const sends: string[] = [];
    const held = new Set(["parent"]);
    const drainer = createOutboxDrainer({
      store,
      senders: {
        entry: async (row) => {
          sends.push(row.client_id);
          return { kind: "sent", result: "x" };
        },
        photo: async (row) => {
          sends.push(row.client_id);
          return { kind: "sent", result: "x" };
        },
      },
      exclusive: createMutex(),
      accountId: () => ALICE,
      isOnline: () => true,
      isHeld: (clientId) => held.has(clientId),
      now: Date.now,
      random: () => 0,
      onChange: () => undefined,
      onStoreError: () => undefined,
      onSent: () => undefined,
    });

    await drainer.drain();
    expect(sends).toEqual([]);

    held.clear();
    await drainer.drain();
    expect(sends).toEqual(["parent", "child"]);
  });
});
