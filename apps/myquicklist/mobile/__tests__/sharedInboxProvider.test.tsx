import { GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { newEntryRow } from "@myquicklist/api-client/utils/entryOutbox";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { serve } from "@platform/mobile/test-support/fakeServer";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AppState, Pressable, Text, type AppStateStatus } from "react-native";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import { useOutbox } from "../src/features/outbox/useOutbox";
import { entryPage } from "./support/entryPage";
import { memoryDropBox, ownerFileOf, type MemoryDropBox } from "./support/memorySharedInbox";
import { resetMockParams } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => jest.requireActual("./support/mockRouter").MOCK_ROUTER);
const mockReport = jest.fn();
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: (...args: unknown[]) => mockReport(...args) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
let mockIds = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `owner-${++mockIds}` }));
jest.mock("../src/lib/session", () => ({
  session: {
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    refreshSession: () => Promise.resolve("unavailable"),
    currentAccount: () => "a@example.com",
    getState: () => ({ status: "signedIn", email: "a@example.com", sessionId: "s" }),
    subscribe: () => () => {},
  },
}));
// The drop box this file's tests put notes in; the real module needs the App Group container.
let mockBox: MemoryDropBox;
jest.mock("../src/features/outbox/sharedInbox", () => ({
  openSharedInbox: () => jest.requireActual("./support/memorySharedInbox").memorySharedInbox(mockBox),
}));

const CLIENT_ID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const OTHER_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

function shared(clientId: string, text: string): string {
  return JSON.stringify({ v: 1, client_id: clientId, captured_at: "2026-12-30T10:00:00.000Z", ownerId: "owner-0", text });
}

function ClearProbe() {
  const { clearAccount } = useOutbox();
  return (
    <Pressable testID="clear" onPress={() => void clearAccount()}>
      <Text>clear</Text>
    </Pressable>
  );
}

beforeEach(() => {
  mockIds = 0;
  mockBox = memoryDropBox();
  mockBox.ownerFile = ownerFileOf("owner-0", "a@example.com");
  resetMockParams();
  // Offline, so notes stay in the outbox where "Just captured" shows them.
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    listener({ isConnected: false } as NetInfoState);
    return jest.fn();
  });
  serve({ "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }), "GET /entries": () => ({ status: 200, data: entryPage() }) });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("the Share extension's notes in the provider", () => {
  it("imports them on launch and again when the app comes back to the foreground, showing each under Just captured", async () => {
    mockBox.files.set(`${CLIENT_ID}.json`, shared(CLIENT_ID, "shared milk"));
    await renderScreen(<CaptureScreen />);
    expect(await screen.findByText("shared milk")).toBeTruthy();
    expect(mockBox.files.size).toBe(0);

    mockBox.files.set(`${OTHER_ID}.json`, shared(OTHER_ID, "shared tent"));
    await act(async () => {
      for (const [type, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
        if (type === "change") (listener as (next: AppStateStatus) => void)("active");
      }
    });
    expect(await screen.findByText("shared tent")).toBeTruthy();
    expect(mockBox.files.size).toBe(0);
  });

  it("signing out or deleting the account clears the drop box and its owner id", async () => {
    await renderScreen(
      <>
        <CaptureScreen />
        <ClearProbe />
      </>,
    );
    mockBox.files.set(`${CLIENT_ID}.json`, shared(CLIENT_ID, "left behind"));
    mockBox.log.length = 0;
    await act(async () => {
      await fireEvent.press(screen.getByTestId("clear"));
    });
    expect(mockBox.log).toEqual(["delete owner", "clear files"]);
    expect(mockBox.files.size).toBe(0);
    expect(mockBox.ownerFile).toBeNull();
  });

  it("still clears the account's notes from the outbox when the drop box won't clear", async () => {
    const rows = memoryOutboxRows();
    const outbox = memoryOutboxStore(rows);
    await outbox.add(newEntryRow("a@example.com", "c1", "kept?", "2026-12-30T10:00:00.000Z"));
    mockBox.ownerUndeletable = true;
    await renderScreen(<ClearProbe />, outbox);
    await act(async () => {
      await fireEvent.press(screen.getByTestId("clear"));
    });
    expect(rows.rows.size).toBe(0);
    expect(mockReport).toHaveBeenCalledWith(expect.objectContaining({ code: "shared_inbox_clear_failed:Error" }));
  });

  it("reports an import that fails by code and still sends the notes already waiting", async () => {
    const rows = memoryOutboxRows();
    const outbox = memoryOutboxStore(rows);
    await outbox.add(newEntryRow("a@example.com", "c1", "waiting note", "2026-12-30T10:00:00.000Z"));
    mockBox.listFails = true;
    const sent: string[] = [];
    jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
      listener({ isConnected: true } as NetInfoState);
      return jest.fn();
    });
    serve({
      "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
      "GET /entries": () => ({ status: 200, data: entryPage() }),
      "POST /entries": () => {
        sent.push("c1");
        return { status: 201, data: entryOf({ id: "saved-c1", client_id: "c1", text: "waiting note" }) };
      },
    });
    await renderScreen(<CaptureScreen />, outbox);
    await waitFor(() => expect(sent).toEqual(["c1"]));
    expect(mockReport).toHaveBeenCalledWith(expect.objectContaining({ code: expect.stringContaining("shared_inbox_import_failed") }));
  });

  it("takes each shared note in once when two drains start at the same moment", async () => {
    mockBox.files.set(`${CLIENT_ID}.json`, shared(CLIENT_ID, "shared milk"));
    const rows = memoryOutboxRows();
    await renderScreen(<CaptureScreen />, memoryOutboxStore(rows));
    await screen.findByText("shared milk");
    mockBox.files.set(`${OTHER_ID}.json`, shared(OTHER_ID, "shared tent"));
    await act(async () => {
      for (let taps = 0; taps < 2; taps++) {
        for (const [type, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
          if (type === "change") (listener as (next: AppStateStatus) => void)("active");
        }
      }
    });
    await screen.findByText("shared tent");
    expect([...rows.rows.values()].filter((row) => row.client_id === OTHER_ID)).toHaveLength(1);
    expect(screen.getAllByText("shared tent")).toHaveLength(1);
  });
});
