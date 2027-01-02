import { submission } from "@myfoodlog/api-client/__tests__/fixtures/foodLogFixtures";
import { planVisitRows, withDependency } from "@myfoodlog/api-client/utils/visitOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxStatus } from "@platform/core/types/outbox/outbox-status";
import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "@platform/core/__tests__/support/memoryOutboxStore";
import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { TEST_IDS } from "../src/constants/testIds";
import MoreScreen from "../src/features/more/MoreScreen";
import NowScreen from "../src/features/now/NowScreen";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

const ACCOUNT = "a@example.com";
const SIGNED_IN = { status: "signedIn", email: ACCOUNT, sessionId: "s" };
const signOut = jest.fn(async () => ({ serverReached: true }));
const SESSION = { start: async () => {}, signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;

let data: MemoryOutboxRows;
let isConnected: boolean;
let sent: SentRequest[];

/** One visit with a new place and two dishes, as Save leaves it on the phone, with no photo (a held file needs the phone's disk). */
async function seedVisit(status: OutboxStatus = OUTBOX_STATUS.QUEUED): Promise<void> {
  const store = memoryOutboxStore(data);
  const ids = new Map<string, number>();
  for (const planned of planVisitRows(submission({ account: ACCOUNT, photos: [] }))) {
    ids.set(planned.row.client_id, await store.add({ ...withDependency(planned, ids), status }));
  }
}

function pressInAlert(label: string): void {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];
  buttons.find((button) => button.text === label)?.onPress?.();
}

async function setNetwork(connected: boolean): Promise<void> {
  isConnected = connected;
  await act(async () => {
    for (const [listener] of jest.mocked(NetInfo.addEventListener).mock.calls) listener({ isConnected } as NetInfoState);
  });
}

beforeEach(() => {
  data = memoryOutboxRows();
  isConnected = false;
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    listener({ isConnected } as NetInfoState);
    return jest.fn();
  });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  sent = serve({ "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }) });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("Now, with visits on the phone", () => {
  it("lists the waiting visit by its place, with its dishes, and says it is offline", async () => {
    await seedVisit();
    await renderScreen(<NowScreen />, memoryOutboxStore(data));
    expect(await screen.findByText("Sample Noodle House")).toBeTruthy();
    expect(screen.getByText("Saved on this phone · 2 dishes")).toBeTruthy();
    expect(screen.getByText(/You're offline\. 1 visit, 2 dishes waiting on this phone\./)).toBeTruthy();
  });

  it("offers Try again and Delete once the server has refused a visit, and Delete takes its place and dishes with it", async () => {
    await seedVisit(OUTBOX_STATUS.FAILED);
    await renderScreen(<NowScreen />, memoryOutboxStore(data));
    await screen.findByText(/Couldn't sync/);
    await fireEvent.press(screen.getByTestId(TEST_IDS.discardRow("visit-1")));
    expect(Alert.alert).toHaveBeenCalledWith("Delete this from the phone?", expect.any(String), expect.any(Array), expect.anything());
    await act(async () => pressInAlert("Delete"));
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(screen.queryByText("Sample Noodle House")).toBeNull();
  });

  it("sends a refused visit again from the start when Try again is pressed", async () => {
    await seedVisit(OUTBOX_STATUS.FAILED);
    await renderScreen(<NowScreen />, memoryOutboxStore(data));
    await screen.findByText(/Couldn't sync/);
    await setNetwork(true);
    sent = serve({
      "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }),
      "POST /places": (body) => ({ status: 201, data: { id: "srv-place", ...body } }),
      "POST /visits": (body) => ({ status: 201, data: { id: "srv-visit", ...body } }),
      "POST /dishes": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
    });
    await fireEvent.press(screen.getByTestId(TEST_IDS.retryRow("visit-1")));
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(sent.filter((request) => request.route.startsWith("POST")).map((request) => request.route)).toEqual(["POST /places", "POST /visits", "POST /dishes", "POST /dishes"]);
  });

  it("reloads the visit cards once its last dish is sent, not after each dish", async () => {
    await seedVisit();
    await setNetwork(true);
    sent = serve({
      "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }),
      "POST /places": (body) => ({ status: 201, data: { id: "srv-place", ...body } }),
      "POST /visits": (body) => ({ status: 201, data: { id: "srv-visit", ...body } }),
      "POST /dishes": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
    });
    await renderScreen(<NowScreen />, memoryOutboxStore(data));
    await waitFor(() => expect(data.rows.size).toBe(0));
    await waitFor(() => expect(sent.at(-1)?.route).toBe("GET /visits"));
    const routes = sent.map((request) => request.route);
    const firstDish = routes.indexOf("POST /dishes");
    const lastDish = routes.lastIndexOf("POST /dishes");
    expect(routes.slice(firstDish, lastDish)).not.toContain("GET /visits");
  });
});

describe("More, with visits on the phone", () => {
  async function showMore(): Promise<void> {
    await renderScreen(
      <SessionProvider session={SESSION}>
        <MoreScreen />
      </SessionProvider>,
      memoryOutboxStore(data),
    );
  }

  it("says how many items will be lost when signing out, and clears them", async () => {
    await seedVisit();
    await showMore();
    await waitFor(() => expect(screen.getByTestId(TEST_IDS.signOut)).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    const body = jest.mocked(Alert.alert).mock.calls.at(-1)?.[1];
    expect(body).toMatch(/4 items haven't synced and will be lost/);
    await act(async () => pressInAlert("Sign out"));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(data.rows.size).toBe(0);
  });
});
