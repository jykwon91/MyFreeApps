import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { createOutboxDrainer } from "@platform/core/outbox/createOutboxDrainer";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import type { OutboxDrainer } from "@platform/core/types/outbox/outbox-drainer";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { createMutex } from "@platform/core/utils/createMutex";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFoodLogSenders } from "../utils/foodLogSenders";
import { planVisitRows, withDependency } from "../utils/visitOutbox";
import { ACCOUNT, submission } from "./fixtures/foodLogFixtures";
import { forgetRequests, installFakeServer, makeFoodLogStore, recordingServer, requestsSeen, serveWith, type Handler } from "./support/fakeServer";

const NOW = Date.parse("2026-12-30T18:10:00Z");

interface Setup {
  drainer: OutboxDrainer;
  rows: ReturnType<typeof memoryOutboxRows>;
  uploads: string[];
}

function setup(handler: Handler, isPhotoFileMissing = false): Setup {
  serveWith(handler);
  const store = makeFoodLogStore();
  const rows = memoryOutboxRows();
  const uploads: string[] = [];
  const senders = createFoodLogSenders({
    dispatch: store.dispatch,
    now: () => NOW,
    photoForm: (clientId, fileUri) => {
      if (isPhotoFileMissing) return null;
      uploads.push(fileUri);
      const form = new FormData();
      form.append("client_id", clientId);
      return form;
    },
  });
  const drainer = createOutboxDrainer({
    store: memoryOutboxStore(rows),
    senders,
    exclusive: createMutex(),
    accountId: () => ACCOUNT,
    isOnline: () => true,
    isHeld: () => false,
    now: () => NOW,
    random: () => 0,
    onChange: () => undefined,
    onStoreError: () => undefined,
    onSent: () => undefined,
  });
  return { drainer, rows, uploads };
}

async function saveVisit(rows: Setup["rows"], overrides: Parameters<typeof submission>[0] = {}): Promise<void> {
  const store = memoryOutboxStore(rows);
  const ids = new Map<string, number>();
  for (const planned of planVisitRows(submission(overrides))) {
    ids.set(planned.row.client_id, await store.add(withDependency(planned, ids)));
  }
}

const sentLines = (): string[] => requestsSeen().map((request) => `${request.method} ${request.url}`);
const waiting = (rows: Setup["rows"]): OutboxRow[] => [...rows.rows.values()];

beforeAll(installFakeServer);
beforeEach(forgetRequests);

describe("a visit saved offline, once the phone is back online", () => {
  it("sends the place, the visit, its dishes and then its photo, and leaves nothing waiting", async () => {
    const server = recordingServer();
    const { drainer, rows } = setup(server.handler);
    await saveVisit(rows);

    await drainer.drain();

    expect(sentLines()).toEqual(["POST /places", "POST /visits", "POST /dishes", "POST /dishes", "POST /visits/srv-visit-1/media"]);
    expect(waiting(rows)).toEqual([]);
  });

  it("gives the visit the id the server made for its place, and each dish and the photo the visit's", async () => {
    const server = recordingServer();
    const { drainer, rows } = setup(server.handler);
    await saveVisit(rows);

    await drainer.drain();

    const bodies = requestsSeen().map((request) => request.data as Record<string, unknown>);
    expect(bodies[1]).toMatchObject({ client_id: "visit-1", place_id: "srv-place-1" });
    expect(bodies[2]).toMatchObject({ client_id: "dish-1", visit_id: "srv-visit-1", name: "Sample noodles" });
    expect(bodies[3]).toMatchObject({ client_id: "dish-2", visit_id: "srv-visit-1" });
  });

  it("asks for a parent once, not once for each dish and photo that follows it", async () => {
    const server = recordingServer();
    const { drainer, rows } = setup(server.handler);
    await saveVisit(rows);

    await drainer.drain();

    expect(sentLines().filter((line) => line === "POST /visits")).toHaveLength(1);
    expect(sentLines().filter((line) => line === "POST /places")).toHaveLength(1);
  });

  it("uploads the photo's file", async () => {
    const { drainer, rows, uploads } = setup(recordingServer().handler);
    await saveVisit(rows);

    await drainer.drain();

    expect(uploads).toEqual(["file:///docs/photos/photo-1.jpg"]);
  });
});

describe("ordering", () => {
  it("never sends a photo while its visit is still waiting", async () => {
    const server = recordingServer();
    const { drainer, rows } = setup((request) => (request.url === "/visits" ? { status: 503 } : server.handler(request)));
    await saveVisit(rows, { place: { kind: "server", place_id: "srv-place" }, dishes: [] });

    await drainer.drain();

    expect(sentLines()).toEqual(["POST /visits"]);
    expect(waiting(rows).map((row) => row.kind)).toEqual(["visit", "photo"]);
  });

  it("sends the photo once its visit has got through", async () => {
    const server = recordingServer();
    let visitAttempts = 0;
    const { drainer, rows } = setup((request) => {
      if (request.url === "/visits" && ++visitAttempts === 1) return { status: 503 };
      return server.handler(request);
    });
    await saveVisit(rows, { place: { kind: "server", place_id: "srv-place" }, dishes: [] });

    await drainer.drain();
    expect(waiting(rows).map((row) => row.kind)).toEqual(["visit", "photo"]);
    await drainer.drain({ isReconnect: true });

    expect(waiting(rows)).toEqual([]);
    expect(sentLines().slice(-2)).toEqual(["POST /visits", "POST /visits/srv-visit-1/media"]);
  });

  it("holds the visit and everything after it while a new place can't be sent", async () => {
    const { drainer, rows } = setup(() => ({ status: 503 }));
    await saveVisit(rows);

    await drainer.drain();

    expect(sentLines()).toEqual(["POST /places"]);
    expect(waiting(rows).map((row) => row.kind)).toEqual(["place", "visit", "dish", "dish", "photo"]);
  });
});

describe("a row after the app was closed", () => {
  it("finds its visit again from its own payload when the rows before it are long gone", async () => {
    const server = recordingServer();
    const first = setup(server.handler);
    await saveVisit(first.rows);
    // Everything but the photo got through in an earlier run; the server has it all.
    for (const row of [...first.rows.rows.values()]) if (row.kind !== "photo") first.rows.rows.delete(row.client_id);
    for (const clientId of ["place-1", "visit-1", "dish-1", "dish-2"]) server.created.set(clientId, `srv-${clientId}`);

    await first.drainer.drain();

    expect(sentLines()).toEqual(["POST /places", "POST /visits", "POST /visits/srv-visit-1/media"]);
    expect(waiting(first.rows)).toEqual([]);
  });
});

describe("what a refusal means for a row", () => {
  it("retries a server error, keeping the row", async () => {
    const { drainer, rows } = setup(() => ({ status: 500 }));
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [], photos: [] });
    await drainer.drain();
    expect(waiting(rows)[0]).toMatchObject({ status: OUTBOX_STATUS.QUEUED, attempts: 1 });
  });

  it("marks a row the server refuses for good as failed, so it is never sent again", async () => {
    const { drainer, rows } = setup(() => ({ status: 422 }));
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [], photos: [] });
    await drainer.drain();
    expect(waiting(rows)[0].status).toBe(OUTBOX_STATUS.FAILED);
  });

  it("treats a place or visit the owner deleted (410) as refused for good", async () => {
    const { drainer, rows } = setup(() => ({ status: 410, data: { detail: { code: "record_deleted" } } }));
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [], photos: [] });
    await drainer.drain();
    expect(waiting(rows)[0].status).toBe(OUTBOX_STATUS.FAILED);
  });

  it("stops everything on a 401 until the next sign-in, keeping the rows", async () => {
    const { drainer, rows } = setup(() => ({ status: 401 }));
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [], photos: [] });
    await drainer.drain();
    expect(drainer.isPaused()).toBe(true);
    expect(waiting(rows)[0].status).toBe(OUTBOX_STATUS.QUEUED);
  });

  it("waits out a Retry-After the server gives", async () => {
    const { drainer, rows } = setup(() => ({ status: 429, headers: { "retry-after": "30" } }));
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [], photos: [] });
    await drainer.drain();
    expect(waiting(rows)[0].next_attempt_at).toBe(NOW + 30_000);
  });

  it("refuses for good a photo whose file is gone from the phone, since no retry brings it back", async () => {
    const { drainer, rows } = setup(recordingServer().handler, true);
    await saveVisit(rows, { place: { kind: "server", place_id: "p" }, dishes: [] });
    await drainer.drain();
    expect(waiting(rows).map((row) => [row.kind, row.status])).toEqual([["photo", OUTBOX_STATUS.FAILED]]);
  });

  it("refuses for good a row whose payload isn't its kind's, without asking the server", async () => {
    const { drainer, rows } = setup(recordingServer().handler);
    const store = memoryOutboxStore(rows);
    await store.add({ client_id: "bad", account_id: ACCOUNT, kind: "visit", payload: { nope: true }, file_uri: null, depends_on: null, captured_at: "2026-12-30T18:00:00Z", attempts: 0, next_attempt_at: 0, status: "queued" });
    await drainer.drain();
    expect(requestsSeen()).toEqual([]);
    expect(waiting(rows)[0].status).toBe(OUTBOX_STATUS.FAILED);
  });
});
