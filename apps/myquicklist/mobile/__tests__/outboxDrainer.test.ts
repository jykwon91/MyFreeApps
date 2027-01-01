import { OUTBOX_MAX_BACKOFF_MS } from "@myquicklist/api-client/constants/outbox";
import { entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { NewOutboxEntry } from "@myquicklist/api-client/types/outbox/new-outbox-entry";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { SendOutcome } from "@myquicklist/api-client/types/outbox/send-outcome";
import { createOutboxDrainer } from "../src/features/outbox/drainOutbox";
import type { OutboxDrainer } from "../src/types/OutboxDrainer";
import { createMutex } from "../src/utils/createMutex";
import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "./support/memoryOutboxStore";

const ALICE = "alice@example.com";
const BOB = "bob@example.com";
const START = Date.parse("2026-12-28T12:00:00Z");

type Answer = SendOutcome | Promise<SendOutcome> | (() => Promise<SendOutcome>);

const sentOf = (entry: OutboxEntry): SendOutcome => ({ kind: "sent", entry: entryOf({ id: `saved-${entry.client_id}`, client_id: entry.client_id, text: entry.text }) });
const RETRY: SendOutcome = { kind: "retry", retryAfterMs: null };

function note(clientId: string, overrides: Partial<NewOutboxEntry> = {}): NewOutboxEntry {
  return { client_id: clientId, account_id: ALICE, text: `note ${clientId}`, captured_at: "2026-12-28T11:00:00.000Z", attempts: 0, next_at: 0, state: "queued", ...overrides };
}

interface Harness {
  data: MemoryOutboxRows;
  drainer: OutboxDrainer;
  /** client_ids in the order they were sent, one per attempt. */
  sends: string[];
  saved: Entry[];
  /** What the next sends answer, in order; once used up, every send gets through. */
  answers: Answer[];
  setAccount: (accountId: string | null) => void;
  setOnline: (isOnline: boolean) => void;
  held: Set<string>;
  maxInFlight: () => number;
  /** Answers every send by what's sent, instead of the queued answers. */
  sendWith: (answer: (entry: OutboxEntry) => SendOutcome) => void;
}

function harness(data: MemoryOutboxRows = memoryOutboxRows(), random = 0): Harness {
  let account: string | null = ALICE;
  let online = true;
  let inFlight = 0;
  let peak = 0;
  const sends: string[] = [];
  const saved: Entry[] = [];
  const answers: Answer[] = [];
  const held = new Set<string>();
  let answerFor: ((entry: OutboxEntry) => SendOutcome) | null = null;
  const drainer = createOutboxDrainer({
    store: memoryOutboxStore(data),
    send: async (entry) => {
      sends.push(entry.client_id);
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      try {
        if (answerFor !== null) return answerFor(entry);
        const next = answers.shift();
        if (next === undefined) return sentOf(entry);
        return await (typeof next === "function" ? next() : next);
      } finally {
        inFlight -= 1;
      }
    },
    exclusive: createMutex(),
    accountId: () => account,
    isOnline: () => online,
    isHeld: (clientId) => held.has(clientId),
    now: Date.now,
    random: () => random,
    onChange: () => undefined,
    onStoreError: () => undefined,
    onSent: (entry) => saved.push(entry),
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

async function seed(data: MemoryOutboxRows, ...entries: NewOutboxEntry[]): Promise<void> {
  const store = memoryOutboxStore(data);
  for (const entry of entries) await store.add(entry);
}

const row = (data: MemoryOutboxRows, clientId: string) => data.rows.get(clientId);

beforeEach(() => {
  jest.useFakeTimers({ now: START });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("the outbox drainer", () => {
  it("sends oldest first, one at a time, and drops each row once the server has it", async () => {
    const data = memoryOutboxRows();
    // Saved in this order, whatever their capture times say.
    await seed(data, note("a", { captured_at: "2026-12-28T11:30:00.000Z" }), note("b", { captured_at: "2026-12-28T11:00:00.000Z" }), note("c"));
    const h = harness(data);

    await h.drainer.drain();

    expect(h.sends).toEqual(["a", "b", "c"]);
    expect(h.saved.map((entry) => entry.id)).toEqual(["saved-a", "saved-b", "saved-c"]);
    expect(data.rows.size).toBe(0);
    expect(h.maxInFlight()).toBe(1);
  });

  it.each([
    ["no answer (offline, timed out)", RETRY],
    ["a server error", RETRY],
    ["408", RETRY],
  ])("waits 2 s and keeps the note queued after %s, then sends it again as the same note", async (_case, answer) => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push(answer);

    await h.drainer.drain();
    // The note behind it doesn't wait for it.
    expect(h.sends).toEqual(["a", "b"]);
    // random 0 gives the bottom of the jitter: half the 2 s step.
    expect(row(data, "a")).toMatchObject({ state: "queued", attempts: 1, next_at: START + 1_000 });

    // Nothing is sent again before the wait is over, however often it's asked.
    await h.drainer.drain();
    await jest.advanceTimersByTimeAsync(999);
    expect(h.sends).toEqual(["a", "b"]);

    await jest.advanceTimersByTimeAsync(1);
    expect(h.sends).toEqual(["a", "b", "a"]);
    expect(data.rows.size).toBe(0);
  });

  it("lets later notes go past one the server keeps failing, whose own waits double to 5 minutes", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("bad"));
    const h = harness(data, 0.5);
    // "bad" always gets a 500; anything else gets through.
    h.answers.length = 0;
    const failBad = (entry: OutboxEntry): SendOutcome => (entry.client_id === "bad" ? RETRY : sentOf(entry));
    h.sendWith(failBad);

    await h.drainer.drain();
    await memoryOutboxStore(data).add(note("good"));
    await h.drainer.drain();
    expect(h.sends).toEqual(["bad", "good"]);
    expect([...data.rows.keys()]).toEqual(["bad"]);

    const waits: number[] = [];
    for (let failure = 1; failure < 10; failure += 1) {
      const wait = (row(data, "bad")?.next_at ?? 0) - Date.now();
      waits.push(wait);
      await jest.advanceTimersByTimeAsync(wait);
      // The wake-up's send settles a few promises later.
      while ((row(data, "bad")?.next_at ?? 0) <= Date.now()) await jest.advanceTimersByTimeAsync(0);
    }
    // Three quarters (the jitter at 0.5) of 2, 4, 8 ... s as the failures mount, up to the 5 minute cap.
    expect(waits.slice(0, 4)).toEqual([1_500, 3_000, 6_000, 12_000]);
    expect(waits.slice(6)).toEqual([96_000, 192_000, 225_000]);
    expect(row(data, "bad")?.attempts).toBe(10);
    expect(row(data, "bad")?.state).toBe("queued");
  });

  it("counts a send that throws as one that didn't get through", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push(() => Promise.reject(new Error("socket closed")));

    await h.drainer.drain();

    expect(row(data, "a")).toMatchObject({ state: "queued", attempts: 1 });
  });

  it("waits as long as a 429's Retry-After asks", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push({ kind: "retry", retryAfterMs: 30_000 });

    await h.drainer.drain();
    expect(row(data, "a")).toMatchObject({ attempts: 1, next_at: START + 30_000 });

    await jest.advanceTimersByTimeAsync(29_999);
    expect(h.sends).toEqual(["a"]);
    await jest.advanceTimersByTimeAsync(1);
    expect(h.sends).toEqual(["a", "a"]);
  });

  it("waits an hour at most, whatever Retry-After says", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push({ kind: "retry", retryAfterMs: 86_400_000 });

    await h.drainer.drain();
    expect(row(data, "a")?.next_at).toBe(START + 3_600_000);
    await jest.advanceTimersByTimeAsync(3_600_000);
    expect(h.sends).toEqual(["a", "a"]);
  });

  it("sends a note at once when the clock has gone back past its wait, rather than leaving it stuck", async () => {
    const data = memoryOutboxRows();
    // Set to wait until a time far beyond any wait the outbox sets: the clock was later when it was set.
    await seed(data, note("a", { attempts: 3, next_at: START + 10 * 86_400_000 }));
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
    await seed(data, note("a", { next_at: START + 60_000 }), note("b", { next_at: START + 60_000 }));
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
      const wait = (row(data, "a")?.next_at ?? 0) - Date.now();
      waits.push(wait);
      await jest.advanceTimersByTimeAsync(wait);
    }
    expect(data.rows.size).toBe(0);
    // 0.5 of the jitter: three quarters of each step (2 s, 4 s, 8 s ... 5 min).
    expect(waits.slice(0, 4)).toEqual([1_500, 3_000, 6_000, 12_000]);
    expect(waits.at(-1)).toBe(OUTBOX_MAX_BACKOFF_MS * 0.75);
    expect(Math.max(...waits)).toBeLessThanOrEqual(OUTBOX_MAX_BACKOFF_MS);
    // Every try was the same note, so the server can only ever keep one.
    expect(new Set(h.sends)).toEqual(new Set(["a"]));
  });

  it("stops on 401 with the note kept, and goes again only once signed back in", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push({ kind: "pause" });

    await h.drainer.drain();
    expect(h.drainer.isPaused()).toBe(true);
    expect(row(data, "a")).toMatchObject({ state: "queued", attempts: 0 });

    await h.drainer.drain();
    await jest.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS);
    expect(h.sends).toEqual(["a"]);

    h.drainer.resume();
    await h.drainer.drain();
    expect(h.sends).toEqual(["a", "a", "b"]);
    expect(data.rows.size).toBe(0);
  });

  it("marks a note any other refusal turned away as failed, never sends it again on its own, and goes on with the rest", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push({ kind: "poison" });

    await h.drainer.drain();
    expect(row(data, "a")).toMatchObject({ state: "failed" });
    expect(h.sends).toEqual(["a", "b"]);

    await h.drainer.drain();
    await jest.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS * 2);
    expect(h.sends).toEqual(["a", "b"]);
    // Kept, words and all, for the owner to try again, copy or delete.
    expect(row(data, "a")?.text).toBe("note a");
  });

  it("runs one send at a time however many drains are asked for, folding the extra ones into the run", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    let answer: (outcome: SendOutcome) => void = () => undefined;
    h.answers.push(() => new Promise((resolve) => (answer = resolve)));

    const first = h.drainer.drain();
    const second = h.drainer.drain();
    const third = h.drainer.drain();
    await jest.advanceTimersByTimeAsync(0);
    expect(h.drainer.isDraining()).toBe(true);
    expect(h.drainer.sendingId()).toBe("a");
    // A note saved while one is on its way goes after it, in the same run.
    await memoryOutboxStore(data).add(note("b"));
    answer(sentOf({ ...note("a"), seq: 1 }));
    await Promise.all([first, second, third]);

    expect(h.sends).toEqual(["a", "b"]);
    expect(h.maxInFlight()).toBe(1);
    expect(h.drainer.isDraining()).toBe(false);
  });

  it("picks up after the app was closed mid-send: the notes are still there, in order, and the one in flight goes again as the same note", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const before = harness(data);
    // The app dies with "a" on its way: whether or not the server got it, no answer came back.
    before.answers.push(() => new Promise<SendOutcome>(() => undefined));
    void before.drainer.drain();
    await jest.advanceTimersByTimeAsync(0);
    expect(before.sends).toEqual(["a"]);

    // Reopened: a new store over the same rows, a new drainer.
    const after = harness(data);
    await after.drainer.drain();

    expect(after.sends).toEqual(["a", "b"]);
    expect(data.rows.size).toBe(0);
  });

  it("only ever sends the signed-in account's notes", async () => {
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

  it("leaves a note alone when the account changed while it was on its way", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"), note("b"));
    const h = harness(data);
    h.answers.push(() => {
      h.setAccount(BOB);
      return Promise.resolve(RETRY);
    });

    await h.drainer.drain();

    expect(h.sends).toEqual(["a"]);
    expect(row(data, "a")).toMatchObject({ attempts: 0, state: "queued" });
  });

  it("sends nothing while the phone is offline, and sends at once when the network comes back, wait or no wait", async () => {
    const data = memoryOutboxRows();
    await seed(data, note("a"));
    const h = harness(data);
    h.answers.push(RETRY, RETRY, RETRY);
    await h.drainer.drain();
    await jest.advanceTimersByTimeAsync(1_000);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(h.sends).toHaveLength(3);
    const waitingUntil = row(data, "a")?.next_at ?? 0;
    expect(waitingUntil).toBeGreaterThan(Date.now());

    h.setOnline(false);
    await h.drainer.drain();
    expect(h.sends).toHaveLength(3);

    h.setOnline(true);
    await h.drainer.drain({ isReconnect: true });
    expect(h.sends).toHaveLength(4);
    expect(data.rows.size).toBe(0);
  });

  it("skips a note held for its delete's Undo, and sends it once let go", async () => {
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

  it("comes back, backing off, when the store fails under it, and never drops the note", async () => {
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
      send: async (entry) => {
        sends.push(entry.client_id);
        return sentOf(entry);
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
    await jest.advanceTimersByTimeAsync(1_000);
    await jest.advanceTimersByTimeAsync(1_999);
    expect(errors).toHaveLength(1);
    const listsBefore = listCalls;
    await jest.advanceTimersByTimeAsync(1);
    expect(listCalls).toBe(listsBefore + 1);

    isBroken = false;
    await jest.advanceTimersByTimeAsync(4_000);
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

    await jest.advanceTimersByTimeAsync(OUTBOX_MAX_BACKOFF_MS);
    await h.drainer.drain();
    expect(h.sends).toEqual(["a"]);
  });
});
