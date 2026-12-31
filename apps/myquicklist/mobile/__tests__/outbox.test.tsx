import { GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { OUTBOX_LIMIT } from "@myquicklist/api-client/constants/outbox";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { AccessibilityInfo, Alert, AppState, type AlertButton, type AppStateStatus } from "react-native";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import ListsScreen from "../src/features/lists/ListsScreen";
import MoreScreen from "../src/features/more/MoreScreen";
import { entryPage } from "./support/entryPage";
import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "@platform/core/__tests__/support/memoryOutboxStore";
import { resetMockParams } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => jest.requireActual("./support/mockRouter").MOCK_ROUTER);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
let mockIds = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${++mockIds}` }));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
}));

// The signed-in account, which a test can change, as signing in as someone else does. The store subscribes as it's
// imported, before this file's own variables exist, so the listeners live in the mock.
let mockAccount: string | null = "a@example.com";
// What renewing the sign-in after a 401 comes to: "signed_out" makes the 401 stand.
let mockRefresh = "unavailable";
jest.mock("../src/lib/session", () => {
  const listeners = new Set<() => void>();
  return {
    sessionListeners: listeners,
    session: {
      tokenStore: { get: () => null, set: () => {}, clear: () => {} },
      refreshSession: () => Promise.resolve(mockRefresh),
      currentAccount: () => mockAccount,
      getState: () => ({ status: "signedIn", email: mockAccount, sessionId: "s" }),
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
});
const mockSessionListeners: Set<() => void> = jest.requireMock<{ sessionListeners: Set<() => void> }>("../src/lib/session").sessionListeners;

const ALICE = "a@example.com";
const BOB = "b@example.com";
const OFFLINE_EMPTY = "You're offline. New notes stay on this phone and sync when you're back.";
const QUEUED_CHIP = "Saved on this phone, will sync: move to another list";

let sent: SentRequest[];
// What the server has: GET /entries answers with it.
let onServer: ReturnType<typeof entryOf>[];
let isConnected: boolean;
let saveReply: (body: Record<string, unknown>) => FakeReply | Promise<FakeReply>;
let data: MemoryOutboxRows;

function savedReply(body: Record<string, unknown>): FakeReply {
  const saved = entryOf({ id: `saved-${String(body.client_id)}`, client_id: String(body.client_id), text: String(body.text), list_id: GROCERIES.id, category_status: "sorted" });
  onServer = [saved, ...onServer.filter((entry) => entry.client_id !== saved.client_id)];
  return { status: 201, data: saved };
}

function routes(): SentRequest[] {
  return serve({
    "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
    "GET /entries": () => ({ status: 200, data: entryPage(...onServer) }),
    "POST /entries": (body) => saveReply(body),
  });
}

const posts = () => sent.filter((request) => request.route === "POST /entries");

/** Tells every NetInfo listener the network changed, as the phone does. */
async function setNetwork(connected: boolean): Promise<void> {
  isConnected = connected;
  await act(async () => {
    for (const [listener] of jest.mocked(NetInfo.addEventListener).mock.calls) listener({ isConnected } as NetInfoState);
  });
}

function note(clientId: string, overrides: Partial<NewOutboxRow> = {}): NewOutboxRow {
  return { ...newEntryRow(ALICE, clientId, `note ${clientId}`, "2026-12-28T11:00:00.000Z"), ...overrides };
}

async function seed(...entries: NewOutboxRow[]): Promise<void> {
  const store = memoryOutboxStore(data);
  for (const entry of entries) await store.add(entry);
}

const field = () => screen.getByLabelText("What's on your mind?");

async function save(text: string): Promise<void> {
  await fireEvent.changeText(field(), text);
  await fireEvent.press(screen.getByTestId("capture-save"));
}

async function showCapture(store: OutboxStore = memoryOutboxStore(data)): Promise<void> {
  await renderScreen(<CaptureScreen />, store);
  await screen.findByText("Just captured");
}

beforeEach(() => {
  mockIds = 0;
  mockAccount = ALICE;
  mockRefresh = "unavailable";
  data = memoryOutboxRows();
  saveReply = savedReply;
  onServer = [];
  isConnected = true;
  resetMockParams();
  // As NetInfo does, a new listener hears the network's state straight away.
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    listener({ isConnected } as NetInfoState);
    return jest.fn();
  });
  sent = routes();
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("saving with the outbox", () => {
  it("puts the note on the phone before anything is sent, then sends it with that note's client_id and capture time", async () => {
    let writesAtSend: string[] = [];
    saveReply = (body) => {
      writesAtSend = [...data.writes];
      return savedReply(body);
    };
    await showCapture();
    await save("oat milk");

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(writesAtSend).toEqual(["add uuid-1"]);
    const body = posts()[0]?.body;
    expect(body).toMatchObject({ text: "oat milk", client_id: "uuid-1" });
    expect(Date.parse(String(body?.captured_at))).not.toBeNaN();
    // Through: off the phone, and its row is the server's.
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(await screen.findByLabelText("Groceries: move to another list")).toBeTruthy();
  });

  it("offline: saves at once on the phone, says so, sends nothing, and sends it all when the network is back", async () => {
    await showCapture();
    await setNetwork(false);
    expect(screen.getByTestId("offline-banner")).toBeTruthy();
    expect(screen.getByText(OFFLINE_EMPTY)).toBeTruthy();

    await save("oat milk");
    await save("eggs");
    expect(field().props.value).toBe("");
    expect(await screen.findByText("You're offline. New notes stay on this phone and sync when you're back · 2 waiting.")).toBeTruthy();
    expect(screen.getAllByLabelText(QUEUED_CHIP)).toHaveLength(2);
    // Every control but Delete waits for the server: the chip doesn't open the move sheet.
    expect(screen.getAllByLabelText(QUEUED_CHIP)[0]?.props.accessibilityState).toEqual({ disabled: true });
    expect((screen.getByText("eggs").props.accessibilityActions as { name: string }[]).map((action) => action.name)).toEqual(["delete"]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(posts()).toHaveLength(0);

    await setNetwork(true);
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts().map((request) => request.body.text)).toEqual(["oat milk", "eggs"]);
    await waitFor(() => expect(screen.queryByTestId("offline-banner")).toBeNull());
    expect(screen.queryByLabelText(QUEUED_CHIP)).toBeNull();
    expect(data.rows.size).toBe(0);
  });

  it("says Syncing, quietly, while notes are on their way, and nothing once they've gone", async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    saveReply = async (body) => {
      await answered;
      return savedReply(body);
    };
    await seed(note("c1"), note("c2"));
    await showCapture();

    expect(await screen.findByText("Syncing 2…")).toBeTruthy();
    await act(async () => answer());
    await waitFor(() => expect(screen.queryByTestId("offline-banner")).toBeNull());
  });

  it("shows the banner on Lists too", async () => {
    await seed(note("c1"));
    isConnected = false;
    await renderScreen(<ListsScreen />, memoryOutboxStore(data));
    expect(await screen.findByText("You're offline. New notes stay on this phone and sync when you're back · 1 waiting.")).toBeTruthy();
  });

  it("picks up the notes left on the phone when the app opens again, oldest first, each as the note it was", async () => {
    await seed(note("c1", { attempts: 2, next_attempt_at: 0 }), note("c2"));
    await showCapture();

    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts().map((request) => request.body.client_id)).toEqual(["c1", "c2"]);
  });

  it("refuses Save at the cap, says why under the box, and leaves the words there", async () => {
    await seed(...Array.from({ length: OUTBOX_LIMIT }, (_unused, index) => note(`c${index}`, { status: "failed" })));
    await showCapture();
    await waitFor(() => expect(screen.getAllByTestId("outbox-row-failed").length).toBeGreaterThan(0));

    await save("one more");

    expect(await screen.findByTestId("capture-refusal")).toBeTruthy();
    expect(screen.getByText(`This phone is holding ${OUTBOX_LIMIT} notes that haven't synced. Get a signal to send them, then save this one.`)).toBeTruthy();
    expect(field().props.value).toBe("one more");
    expect(data.rows.size).toBe(OUTBOX_LIMIT);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(posts()).toHaveLength(0);
  });

  it("never fails a save the phone stored: a read of the outbox failing afterwards still leaves one note, sent once", async () => {
    let isReadBroken = false;
    const real = memoryOutboxStore(data);
    const flaky: OutboxStore = {
      ...real,
      list: (accountId) => (isReadBroken ? Promise.reject(new Error("disk I/O")) : real.list(accountId)),
    };
    await showCapture(flaky);
    isReadBroken = true;

    await save("oat milk");

    expect(field().props.value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(data.rows.size).toBe(1);
    // Pressing Save again on an empty box makes nothing; reads come back and the one note goes.
    await fireEvent.press(screen.getByTestId("capture-save"));
    isReadBroken = false;
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 5_000 });
    expect(posts()[0]?.body.client_id).toBe("uuid-1");
    await waitFor(() => expect(data.rows.size).toBe(0));
  });

  it("sends the note straight away when the phone can't store it, and says so", async () => {
    const broken: OutboxStore = { ...memoryOutboxStore(data), add: () => Promise.reject(new Error("disk full")) };
    await showCapture(broken);

    await save("oat milk");

    expect(await screen.findByRole("alert", { name: "Couldn't store this note on the phone, so it was sent straight away." })).toBeTruthy();
    expect(posts()).toHaveLength(1);
    expect(field().props.value).toBe("");
  });

  it("puts the words back when the phone can't store the note and sending it fails too, and a retry is the same note", async () => {
    saveReply = () => ({ status: 503, data: {} });
    const broken: OutboxStore = { ...memoryOutboxStore(data), add: () => Promise.reject(new Error("disk full")) };
    await showCapture(broken);

    await save("oat milk");

    expect(await screen.findByRole("alert", { name: "Couldn't store this note on the phone or send it. It's still in the box, so press Save to try again." })).toBeTruthy();
    expect(field().props.value).toBe("oat milk");
    saveReply = savedReply;
    await fireEvent.press(screen.getByTestId("capture-save"));
    await waitFor(() => expect(posts()).toHaveLength(2));
    const [first, again] = posts().map((request) => request.body.client_id);
    expect(again).toBe(first);
  });

  it("tries opening storage that failed to open again, after a wait, and then keeps notes on the phone", async () => {
    jest.useFakeTimers();
    let opens = 0;
    const store = memoryOutboxStore(data);
    const openStore = () => (++opens === 1 ? Promise.reject(new Error("can't open")) : Promise.resolve(store));
    await renderScreen(<CaptureScreen />, store, openStore);
    await screen.findByText("Just captured");

    // Not open: the note is sent straight away, and the open isn't tried again at once.
    await save("milk");
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(opens).toBe(1);
    expect(data.writes).toEqual([]);

    await act(async () => jest.advanceTimersByTimeAsync(5_000));
    await setNetwork(false);
    await save("eggs");
    await waitFor(() => expect(data.writes).toHaveLength(1));
    expect(data.writes[0]).toMatch(/^add /);
    expect(opens).toBe(2);
    expect(posts()).toHaveLength(1);
  });

  it("never makes a second note when a straight-away send's answer was lost and the same words are saved once storage opens", async () => {
    jest.useFakeTimers();
    let isAnswerLost = true;
    saveReply = (body) => {
      const reply = savedReply(body);
      // The server keeps it, but the answer never reaches the phone.
      if (isAnswerLost) throw new Error("Network Error");
      return { ...reply, status: 200 };
    };
    let opens = 0;
    const store = memoryOutboxStore(data);
    const openStore = () => (++opens === 1 ? Promise.reject(new Error("can't open")) : Promise.resolve(store));
    await renderScreen(<CaptureScreen />, store, openStore);
    await screen.findByText("Just captured");

    await save("oat milk");
    expect(await screen.findByRole("alert", { name: "Couldn't store this note on the phone or send it. It's still in the box, so press Save to try again." })).toBeTruthy();
    expect(field().props.value).toBe("oat milk");
    expect(onServer).toHaveLength(1);

    // The open's backoff ends; Save again, the same words: storage opens and keeps the note.
    isAnswerLost = false;
    await act(async () => jest.advanceTimersByTimeAsync(5_000));
    await fireEvent.press(screen.getByTestId("capture-save"));
    await waitFor(() => expect(field().props.value).toBe(""));
    expect(opens).toBe(2);
    const [firstId] = posts().map((request) => request.body.client_id);
    expect(data.writes[0]).toBe(`add ${String(firstId)}`);

    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(posts().map((request) => request.body.client_id)).toEqual([firstId, firstId]);
    expect(posts()[1]?.body.captured_at).toBe(posts()[0]?.body.captured_at);
    expect(onServer).toHaveLength(1);
  });

  it("keeps the words in the box, taking no typing, while a note the phone couldn't store is sent", async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    saveReply = async (body) => {
      await answered;
      return savedReply(body);
    };
    const broken: OutboxStore = { ...memoryOutboxStore(data), add: () => Promise.reject(new Error("disk full")) };
    await showCapture(broken);

    await save("oat milk");
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(field().props.value).toBe("oat milk");
    await fireEvent.changeText(field(), "oat milk and eggs");
    expect(field().props.value).toBe("oat milk");
    expect(screen.getByText("Saving…")).toBeTruthy();

    await act(async () => answer());
    await waitFor(() => expect(field().props.value).toBe(""));
  });

  it("makes a new capture when the words change after a failed send", async () => {
    saveReply = () => ({ status: 503, data: {} });
    const broken: OutboxStore = { ...memoryOutboxStore(data), add: () => Promise.reject(new Error("disk full")) };
    await showCapture(broken);
    await save("oat milk");
    await waitFor(() => expect(posts()).toHaveLength(1));
    await screen.findByRole("alert");

    await save("oat milk and eggs");
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1]?.body.client_id).not.toBe(posts()[0]?.body.client_id);
  });

  it("says aloud that an offline note is on the phone", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await showCapture();
    await setNetwork(false);

    await save("oat milk");

    await waitFor(() => expect(announce.mock.calls.some(([text]) => text === "Saved on this phone. It will sync when you're back online.")).toBe(true));
  });
});

const LISTS_UNREACHABLE = "Couldn't load your lists. New notes still save and sync when the server is back.";

describe("opening the app with the server out of reach", () => {
  it("still shows every note waiting on the phone, with the banner and a notice that leaves the rows alone", async () => {
    serve({
      "GET /lists": () => Promise.reject(new Error("Network Error")),
      "GET /entries": () => Promise.reject(new Error("Network Error")),
      "POST /entries": () => Promise.reject(new Error("Network Error")),
    });
    await seed(note("c1", { payload: { text: "milk" } }), note("c2", { payload: { text: "tent" } }), note("c3", { payload: { text: "eggs" } }));
    await renderScreen(<CaptureScreen />, memoryOutboxStore(data));

    expect(await screen.findByText("milk")).toBeTruthy();
    expect(screen.getByText("tent")).toBeTruthy();
    expect(screen.getByText("eggs")).toBeTruthy();
    expect(screen.getAllByLabelText(QUEUED_CHIP)).toHaveLength(3);
    expect(screen.getByTestId("offline-banner")).toBeTruthy();
    expect(await screen.findByTestId("refresh-notice")).toBeTruthy();
    expect(screen.getByText("Couldn't refresh from the server.")).toBeTruthy();
    // Not the full panel that would stand in for the rows.
    expect(screen.queryByText("Couldn't load your lists.")).toBeNull();
    expect(data.rows.size).toBe(3);
  });

  it("on Lists, says a failed load can't show the lists and that notes still save, with the phone saying it's online", async () => {
    serve({ "GET /lists": () => Promise.reject(new Error("Network Error")), "GET /entries": () => Promise.reject(new Error("Network Error")) });
    await renderScreen(<ListsScreen />, memoryOutboxStore(data));

    expect(await screen.findByText(LISTS_UNREACHABLE)).toBeTruthy();
    expect(screen.getByText("Try again")).toBeTruthy();
  });

  it("on Lists, says the same at once when the phone says it's offline, while the load is still out", async () => {
    serve({ "GET /lists": () => new Promise(() => undefined), "GET /entries": () => new Promise(() => undefined) });
    isConnected = false;
    await renderScreen(<ListsScreen />, memoryOutboxStore(data));

    expect(await screen.findByText(LISTS_UNREACHABLE)).toBeTruthy();
  });

  it("on Capture, a load that fails for want of a network still gets the notice with the phone offline", async () => {
    serve({
      "GET /lists": () => Promise.reject(new Error("Network Error")),
      "GET /entries": () => Promise.reject(new Error("Network Error")),
    });
    isConnected = false;
    await seed(note("c1", { payload: { text: "milk" } }));
    await renderScreen(<CaptureScreen />, memoryOutboxStore(data));

    expect(await screen.findByText("milk")).toBeTruthy();
    expect(await screen.findByTestId("refresh-notice")).toBeTruthy();
    expect(screen.getByText(/You're offline/)).toBeTruthy();
  });
});

describe("waiting to sync", () => {
  it("says Waiting to sync once every note's send has failed, even with the phone online and the waits short", async () => {
    saveReply = () => ({ status: 503, data: {} });
    await seed(note("c1"), note("c2"), note("c3"));
    await showCapture();

    await waitFor(() => expect(posts()).toHaveLength(3));
    expect(await screen.findByText("Waiting to sync 3…")).toBeTruthy();
    expect(screen.queryByText("Syncing 3…")).toBeNull();
  });

  it("says Waiting to sync while every note waits out a long Retry-After", async () => {
    saveReply = () => ({ status: 429, data: {}, headers: { "retry-after": "60" } });
    await seed(note("c1"));
    await showCapture();

    expect(await screen.findByText("Waiting to sync 1…")).toBeTruthy();
  });

  it("doesn't count a note waiting on its delete's Undo", async () => {
    await showCapture();
    await setNetwork(false);
    await save("oat milk");
    expect(await screen.findByText("You're offline. New notes stay on this phone and sync when you're back · 1 waiting.")).toBeTruthy();

    await act(async () => fireEvent(screen.getByText("oat milk"), "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(await screen.findByText(OFFLINE_EMPTY)).toBeTruthy();
  });

  it("stops on a 401 with the sign-in over, says Waiting to sync, and tries again back from the background", async () => {
    mockRefresh = "signed_out";
    let refuse = true;
    saveReply = (body) => (refuse ? { status: 401, data: {} } : savedReply(body));
    await seed(note("c1"));
    await showCapture();

    expect(await screen.findByText("Waiting to sync 1…")).toBeTruthy();
    expect(data.rows.size).toBe(1);

    refuse = false;
    await act(async () => {
      for (const [type, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
        if (type === "change") (listener as (next: AppStateStatus) => void)("active");
      }
    });
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(posts().map((request) => request.body.client_id)).toEqual(["c1", "c1"]);
  });
});

describe("account keys", () => {
  it("finds the notes again when signing back in with different capitals", async () => {
    await seed(note("c1", { account_id: "jason@x.com" }));
    mockAccount = " Jason@X.com";
    await showCapture();

    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(posts().map((request) => request.body.client_id)).toEqual(["c1"]);
  });

  it("writes new notes under the trimmed, lowercased email", async () => {
    mockAccount = "Jason@X.com";
    await showCapture();
    await setNetwork(false);
    await save("oat milk");

    await waitFor(() => expect(data.rows.get("uuid-1")?.account_id).toBe("jason@x.com"));
  });
});

describe("a note the server refused", () => {
  beforeEach(() => {
    saveReply = () => ({ status: 422, data: { detail: "Too long" } });
  });

  it("says Couldn't sync, isn't sent again on its own, and Try again sends it as the same note", async () => {
    jest.useFakeTimers();
    await showCapture();
    await save("oat milk");

    expect(await screen.findByTestId("outbox-row-failed")).toBeTruthy();
    expect(screen.getByText("Couldn't sync")).toBeTruthy();
    expect(screen.getByText("oat milk")).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(10 * 60_000));
    expect(posts()).toHaveLength(1);

    saveReply = savedReply;
    await fireEvent.press(screen.getByTestId("outbox-retry"));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts().map((request) => request.body.client_id)).toEqual(["uuid-1", "uuid-1"]);
    await waitFor(() => expect(screen.queryByTestId("outbox-row-failed")).toBeNull());
  });

  it("copies the words", async () => {
    await showCapture();
    await save("oat milk");

    await fireEvent.press(await screen.findByRole("button", { name: "Copy: oat milk" }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("oat milk");
    expect(await screen.findByRole("alert", { name: "Copied." })).toBeTruthy();
  });

  it("deletes from the phone with Undo, and Undo brings it back", async () => {
    await showCapture();
    await save("oat milk");

    await fireEvent.press(await screen.findByRole("button", { name: "Delete: oat milk" }));
    expect(screen.queryByTestId("outbox-row-failed")).toBeNull();
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByTestId("outbox-row-failed")).toBeTruthy();
    expect(data.rows.size).toBe(1);
  });
});

describe("deleting a note still on the phone", () => {
  it("hides it at once, sends nothing while Undo shows, and takes it off the phone when the toast goes", async () => {
    jest.useFakeTimers();
    await showCapture();
    await setNetwork(false);
    await save("oat milk");
    const text = await screen.findByText("oat milk");

    await act(async () => fireEvent(text, "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(screen.queryByText("oat milk")).toBeNull();
    // Back online during the Undo: it's held, not sent.
    await setNetwork(true);
    expect(posts()).toHaveLength(0);
    expect(data.rows.size).toBe(1);

    await act(async () => jest.advanceTimersByTimeAsync(6_000));
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(posts()).toHaveLength(0);
    expect(sent.some((request) => request.route.startsWith("DELETE"))).toBe(false);
  });

  it("sends it after all when Undo is pressed", async () => {
    await showCapture();
    await setNetwork(false);
    await save("oat milk");
    await act(async () => fireEvent(await screen.findByText("oat milk"), "accessibilityAction", { nativeEvent: { actionName: "delete" } }));

    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByText("oat milk")).toBeTruthy();
    await setNetwork(true);
    await waitFor(() => expect(posts()).toHaveLength(1));
  });
});

describe("accounts", () => {
  it("never shows or sends another account's notes, and sends them once that account signs in", async () => {
    await seed(note("mine"), note("theirs", { account_id: BOB, payload: { text: "bob's note" } }));
    await showCapture();

    await waitFor(() => expect([...data.rows.keys()]).toEqual(["theirs"]));
    expect(posts().map((request) => request.body.client_id)).toEqual(["mine"]);
    expect(screen.queryByText("bob's note")).toBeNull();

    mockAccount = BOB;
    await act(async () => {
      for (const listener of mockSessionListeners) listener();
    });
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1]?.body.client_id).toBe("theirs");
  });
});

describe("signing out with notes waiting", () => {
  const signOut = jest.fn(async () => ({ serverReached: true }));
  // useSyncExternalStore needs the same state object back until it changes.
  const SIGNED_IN = { status: "signedIn", email: ALICE, sessionId: "s" };
  const SESSION = { start: async () => {}, signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;

  function pressInAlert(label: string): void {
    const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];
    buttons.find((button) => button.text === label)?.onPress?.();
  }

  async function showMore(): Promise<void> {
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    // Offline, so the notes stay put while the test looks.
    isConnected = false;
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
      memoryOutboxStore(data),
    );
  }

  it("says how many will be lost, and Cancel keeps them and the session", async () => {
    await seed(note("c1"), note("c2"), note("c3", { status: "failed" }));
    await showMore();

    await waitFor(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
      expect(Alert.alert).toHaveBeenLastCalledWith(
        "Sign out of MyQuickList?",
        "3 notes haven't synced and will be lost if you sign out. Sign out anyway?",
        expect.any(Array),
        expect.anything(),
      );
    });
    await act(async () => pressInAlert("Cancel"));
    expect(signOut).not.toHaveBeenCalled();
    expect(data.rows.size).toBe(3);
  });

  it("stays signed in, notes intact, when the notes can't be cleared", async () => {
    await seed(note("c1"));
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    isConnected = false;
    const store: OutboxStore = { ...memoryOutboxStore(data), clearAccount: () => Promise.reject(new Error("disk I/O")) };
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
      store,
    );

    await waitFor(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
      expect(Alert.alert).toHaveBeenLastCalledWith(expect.any(String), "1 note hasn't synced and will be lost if you sign out. Sign out anyway?", expect.any(Array), expect.anything());
    });
    await act(async () => pressInAlert("Sign out"));

    expect(await screen.findByRole("alert", { name: "Couldn't clear the notes waiting on this phone, so you're still signed in. Try again." })).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
    expect(data.rows.size).toBe(1);
  });

  it("lets the user sign out when the phone's store won't open, saying the notes couldn't be checked", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    isConnected = false;
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
      memoryOutboxStore(data),
      () => Promise.reject(new Error("can't open")),
    );

    await waitFor(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
      expect(Alert.alert).toHaveBeenLastCalledWith(expect.any(String), "Notes saved on this phone couldn't be checked. Sign out anyway?", expect.any(Array), expect.anything());
    });
    await act(async () => pressInAlert("Sign out"));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });

  it("clears only this account's notes when signing out anyway", async () => {
    await seed(note("c1"), note("theirs", { account_id: BOB }));
    await showMore();

    await waitFor(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
      expect(Alert.alert).toHaveBeenLastCalledWith(expect.any(String), "1 note hasn't synced and will be lost if you sign out. Sign out anyway?", expect.any(Array), expect.anything());
    });
    await act(async () => pressInAlert("Sign out"));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect([...data.rows.keys()]).toEqual(["theirs"]);
    expect(data.writes.indexOf(`clear ${ALICE}`)).toBeGreaterThanOrEqual(0);
  });
});
