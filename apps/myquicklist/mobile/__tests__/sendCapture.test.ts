import { entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import { sendCaptureWith } from "../src/features/outbox/sendCapture";
import { makeStore } from "../src/lib/store";

// The sign-in can't be renewed: a 401 then means it's over, not that the server was out of reach.
jest.mock("../src/lib/session", () => {
  const { MOCK_SESSION } = jest.requireActual("./support/mockSession");
  return { session: { ...MOCK_SESSION.session, refreshSession: () => Promise.resolve("signed_out") } };
});

const NOW = Date.parse("2026-12-28T12:00:00Z");
const ENTRY: OutboxEntry = { seq: 1, client_id: "c1", account_id: "a@example.com", text: "oat milk", captured_at: "2026-12-28T11:00:00.000Z", attempts: 0, next_at: 0, state: "queued" };

let store: ReturnType<typeof makeStore>;

function answering(reply: () => FakeReply | Promise<FakeReply>) {
  const sent = serve({ "GET /lists": () => ({ status: 200, data: [] }), "POST /entries": reply });
  return { sent, send: sendCaptureWith(store.dispatch, () => NOW) };
}

beforeEach(() => {
  store = makeStore();
});

afterEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("sending one outbox note", () => {
  it("posts the note as saved, capture time and all, and hands back the server's copy", async () => {
    const saved = entryOf({ id: "e1", client_id: "c1", text: "oat milk" });
    const { sent, send } = answering(() => ({ status: 201, data: saved }));

    expect(await send(ENTRY)).toEqual({ kind: "sent", entry: saved });
    expect(sent.find((request) => request.route === "POST /entries")?.body).toEqual({ text: "oat milk", client_id: "c1", captured_at: ENTRY.captured_at });
  });

  it("counts the server's 200 for a note it already has as sent", async () => {
    const saved = entryOf({ id: "e1", client_id: "c1" });
    const { send } = answering(() => ({ status: 200, data: saved }));
    expect(await send(ENTRY)).toEqual({ kind: "sent", entry: saved });
  });

  it("tries again later on no answer, a server error and 408", async () => {
    for (const reply of [() => Promise.reject(new Error("Network Error")), () => ({ status: 503, data: {} }), () => ({ status: 408, data: {} })]) {
      const { send } = answering(reply as () => FakeReply);
      expect(await send(ENTRY)).toEqual({ kind: "retry", retryAfterMs: null });
    }
  });

  it("waits as long as a 429's Retry-After says", async () => {
    const { send } = answering(() => ({ status: 429, data: { detail: "Too many" }, headers: { "retry-after": "30" } }));
    expect(await send(ENTRY)).toEqual({ kind: "retry", retryAfterMs: 30_000 });
  });

  it("stops on 401, and gives up on any other refusal", async () => {
    expect(await answering(() => ({ status: 401, data: {} })).send(ENTRY)).toEqual({ kind: "pause" });
    expect(await answering(() => ({ status: 422, data: {} })).send(ENTRY)).toEqual({ kind: "poison" });
  });
});
