import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "@platform/core/__tests__/support/memoryOutboxStore";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { Alert, type AlertButton } from "react-native";
import { TEST_IDS } from "../src/constants/testIds";
import LogVisitScreen from "../src/features/logVisit/LogVisitScreen";
import { registerVisitNudge } from "../src/services/nudge/nudgeService";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({
  router: { canGoBack: () => false, back: jest.fn(), replace: jest.fn() },
  usePreventRemove: jest.fn(),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/services/nudge/nudgeService", () => ({ registerVisitNudge: jest.fn().mockResolvedValue("geofence") }));
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

// A character count is for the eye: it is hidden from screen readers, which hear the field's own limit.
const HIDDEN_TOO = { includeHiddenElements: true } as const;
const NEARBY = {
  items: [{ provider_ref: "node/1", name: "Sample Noodle House", address: "1 Example Street", cuisine: "noodle", lat: 10.123, lng: 20.456 }],
  attribution: "© OpenStreetMap contributors",
};

let sent: SentRequest[];
let isConnected: boolean;
let data: MemoryOutboxRows;

function routes(): SentRequest[] {
  return serve({
    "GET /places/nearby": () => ({ status: 200, data: NEARBY }),
    "GET /places": () => ({ status: 200, data: { items: [], next_cursor: null } }),
    "POST /places": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
    "POST /visits": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
    "POST /dishes": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
  });
}

async function setNetwork(connected: boolean): Promise<void> {
  isConnected = connected;
  await act(async () => {
    for (const [listener] of jest.mocked(NetInfo.addEventListener).mock.calls) listener({ isConnected } as NetInfoState);
  });
}

async function addPlaceYourself(name: string): Promise<void> {
  await fireEvent.press(screen.getByTestId(TEST_IDS.addPlaceYourself));
  await fireEvent.changeText(screen.getByTestId(TEST_IDS.manualName), name);
  await fireEvent.press(screen.getByTestId(TEST_IDS.manualUse));
}

function pressInAlert(label: string): void {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];
  buttons.find((button) => button.text === label)?.onPress?.();
}

beforeEach(() => {
  data = memoryOutboxRows();
  isConnected = true;
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    listener({ isConnected } as NetInfoState);
    return jest.fn();
  });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  sent = routes();
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("logging a visit", () => {
  it("shows every text limit with its count from the start, and keeps Save off until a place is picked", async () => {
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    expect(screen.getByText("0 / 4,000", HIDDEN_TOO)).toBeTruthy();
    // The place search and the dish name.
    expect(screen.getAllByText("0 / 200", HIDDEN_TOO)).toHaveLength(2);
    expect(screen.getByText("Pick a place to save this visit.")).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.saveVisit).props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId(TEST_IDS.addPlaceYourself));
    expect(screen.getByText("0 / 400", HIDDEN_TOO)).toBeTruthy();
    expect(screen.getByText("0 / 120", HIDDEN_TOO)).toBeTruthy();
  });

  it("saves offline at once, with its place, dishes and notes waiting in order, and sends nothing", async () => {
    await setNetwork(false);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await addPlaceYourself("Corner Cafe");
    await fireEvent.press(screen.getByTestId(TEST_IDS.visitReaction("loved")));
    await fireEvent.changeText(screen.getByTestId(TEST_IDS.dishName), "Sample noodles");
    await fireEvent.press(screen.getByTestId(TEST_IDS.addDish));
    await fireEvent.changeText(screen.getByTestId(TEST_IDS.notes), "Busy at noon");
    await fireEvent.press(screen.getByTestId(TEST_IDS.wouldReturn("yes")));
    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));

    await waitFor(() => expect([...data.rows.values()].map((row) => row.kind)).toEqual(["place", "visit", "dish"]));
    expect(sent.filter((request) => request.route.startsWith("POST"))).toEqual([]);
    const [place, visit, dish] = [...data.rows.values()];
    expect(visit.depends_on).toBe(place.id);
    expect(dish.depends_on).toBe(visit.id);
    expect(screen.getByRole("alert", { name: "Saved on this phone. It will sync when you're back online." })).toBeTruthy();
  });

  it("sends the place, then the visit, then the dish once the phone is back online", async () => {
    await setNetwork(false);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await addPlaceYourself("Corner Cafe");
    await fireEvent.changeText(screen.getByTestId(TEST_IDS.dishName), "Sample noodles");
    await fireEvent.press(screen.getByTestId(TEST_IDS.addDish));
    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));
    await waitFor(() => expect(data.rows.size).toBe(3));

    await setNetwork(true);
    await waitFor(() => expect(data.rows.size).toBe(0));
    expect(sent.filter((request) => request.route.startsWith("POST")).map((request) => request.route)).toEqual(["POST /places", "POST /visits", "POST /dishes"]);
  });

  it("asks before leaving a visit that has been started", async () => {
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await addPlaceYourself("Corner Cafe");
    const { usePreventRemove } = jest.requireMock<{ usePreventRemove: jest.Mock }>("expo-router");
    expect(usePreventRemove).toHaveBeenLastCalledWith(true, expect.any(Function));
  });
});

describe("picking one of your own places", () => {
  it("searches every page of the saved places, not just the first, and offers a place still waiting on the phone", async () => {
    const savedPlace = (name: string) => ({ id: `srv-${name}`, client_id: `c-${name}`, provider: "manual", provider_ref: null, name, address: null, cuisine: null, lat: null, lng: null });
    sent = serve({
      "GET /places": (_body, params) =>
        params.cursor === undefined
          ? { status: 200, data: { items: [savedPlace("First Page Diner")], next_cursor: "page-2" } }
          : { status: 200, data: { items: [savedPlace("Hidden Gem Bistro")], next_cursor: null } },
    });
    const store = memoryOutboxStore(data);
    await store.add({
      client_id: "pending-place",
      account_id: "a@example.com",
      kind: "place",
      payload: { client_id: "pending-place", provider: "manual", provider_ref: null, name: "Gem Waiting Cafe", address: null, cuisine: null, lat: null, lng: null },
      file_uri: null,
      depends_on: null,
      attempts: 0,
      next_attempt_at: 0,
      status: "queued",
      captured_at: "2026-01-01T00:00:00Z",
    });
    await setNetwork(false);
    await renderScreen(<LogVisitScreen />, store);

    await fireEvent.changeText(screen.getByLabelText("Search for a place"), "gem");

    expect(await screen.findByText("Hidden Gem Bistro")).toBeTruthy();
    expect(screen.getByText("Gem Waiting Cafe")).toBeTruthy();
    expect(screen.queryByText("First Page Diner")).toBeNull();
  });

  it("says it is still searching while a later page loads", async () => {
    let releasePageTwo: () => void = () => {};
    const pageTwo = new Promise<void>((resolve) => {
      releasePageTwo = resolve;
    });
    sent = serve({
      "GET /places": async (_body, params) => {
        if (params.cursor === undefined) return { status: 200, data: { items: [], next_cursor: "page-2" } };
        await pageTwo;
        return { status: 200, data: { items: [], next_cursor: null } };
      },
    });
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));

    await fireEvent.changeText(screen.getByLabelText("Search for a place"), "gem");

    expect(await screen.findByLabelText("Searching all your places")).toBeTruthy();
    releasePageTwo();
    await waitFor(() => expect(screen.queryByLabelText("Searching all your places")).toBeNull());
  });

  it("says a page failed, keeps what it found, and tries that page again on Try again", async () => {
    const savedPlace = (name: string) => ({ id: `srv-${name}`, client_id: `c-${name}`, provider: "manual", provider_ref: null, name, address: null, cuisine: null, lat: null, lng: null });
    let pageTwoAnswers = 0;
    sent = serve({
      "GET /places": (_body, params) => {
        if (params.cursor === undefined) return { status: 200, data: { items: [savedPlace("Gem First Diner")], next_cursor: "page-2" } };
        pageTwoAnswers += 1;
        return pageTwoAnswers === 1 ? { status: 500, data: {} } : { status: 200, data: { items: [savedPlace("Hidden Gem Bistro")], next_cursor: null } };
      },
    });
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));

    await fireEvent.changeText(screen.getByLabelText("Search for a place"), "gem");

    expect(await screen.findByText("Couldn't search all your places.")).toBeTruthy();
    expect(screen.getByText("Gem First Diner")).toBeTruthy();
    await fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Hidden Gem Bistro")).toBeTruthy();
    expect(screen.queryByText("Couldn't search all your places.")).toBeNull();
  });
});

describe("Find places", () => {
  it("explains before the phone asks, and asks for nothing when the owner says not now", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as Location.LocationPermissionResponse);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await fireEvent.press(screen.getByTestId(TEST_IDS.findPlaces));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Use your location?", expect.any(String), expect.any(Array), expect.anything()));
    await act(async () => pressInAlert("Not now"));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(sent.some((request) => request.route === "GET /places/nearby")).toBe(false);
  });

  it("looks up places for the one tap, offers them, and keeps no coordinates once it has", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true } as Location.LocationPermissionResponse);
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ coords: { latitude: 10.1234567, longitude: 20.7654321 } } as Location.LocationObject);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await fireEvent.press(screen.getByTestId(TEST_IDS.findPlaces));
    expect(await screen.findByText("Sample Noodle House")).toBeTruthy();
    const lookup = sent.find((request) => request.route === "GET /places/nearby");
    expect(lookup?.params).toMatchObject({ lat: 10.1234567, lng: 20.7654321 });
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    // A place typed in afterwards has no position at all: the fix was for the lookup only.
    await fireEvent.press(screen.getByTestId(TEST_IDS.addPlaceYourself));
    await fireEvent.changeText(screen.getByTestId(TEST_IDS.manualName), "Corner Cafe");
    await fireEvent.press(screen.getByTestId(TEST_IDS.manualUse));
    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));
    await waitFor(() => expect(sent.some((request) => request.route === "POST /places")).toBe(true));
    const place = sent.find((request) => request.route === "POST /places");
    expect(place?.body).toMatchObject({ lat: null, lng: null });
    // Nothing else the app sent or stored carries the exact fix.
    const everything = JSON.stringify([...sent.filter((request) => request.route !== "GET /places/nearby"), ...data.rows.values()]);
    expect(everything).not.toContain("10.1234567");
    expect(everything).not.toContain("20.7654321");
  });

  it("sets the reminder from the restaurant's own position and never from the phone's fix, and only once the visit is saved", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true } as Location.LocationPermissionResponse);
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ coords: { latitude: 10.1234567, longitude: 20.7654321 } } as Location.LocationObject);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await fireEvent.press(screen.getByTestId(TEST_IDS.findPlaces));
    await fireEvent.press(await screen.findByText("Sample Noodle House"));
    expect(registerVisitNudge).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));

    await waitFor(() => expect(registerVisitNudge).toHaveBeenCalledTimes(1));
    const [input] = jest.mocked(registerVisitNudge).mock.calls[0];
    expect(input).toMatchObject({ placeCoordinates: { latitude: 10.123, longitude: 20.456 }, neverNudge: false });
    await waitFor(() => expect(sent.some((request) => request.route === "POST /visits")).toBe(true));
    expect(input.visitClientId).toBe(sent.find((request) => request.route === "POST /visits")?.body.client_id);
    expect(JSON.stringify(input)).not.toContain("10.1234567");
    expect(JSON.stringify(input)).not.toContain("20.7654321");
  });

  it("sets the reminder with no position for a place typed in, which has none", async () => {
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await addPlaceYourself("Corner Cafe");

    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));

    await waitFor(() => expect(registerVisitNudge).toHaveBeenCalledTimes(1));
    expect(jest.mocked(registerVisitNudge).mock.calls[0][0]).toMatchObject({ placeCoordinates: null });
  });

  it("still saves the visit when the reminder can't be set", async () => {
    jest.mocked(registerVisitNudge).mockRejectedValueOnce(new Error("notifications unavailable"));
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await addPlaceYourself("Corner Cafe");

    await fireEvent.press(screen.getByTestId(TEST_IDS.saveVisit));

    await waitFor(() => expect(sent.some((request) => request.route === "POST /visits")).toBe(true));
    expect(screen.getByRole("alert", { name: "Visit saved." })).toBeTruthy();
  });

  it("says so, and offers the manual route, when location is off", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as Location.LocationPermissionResponse);
    await renderScreen(<LogVisitScreen />, memoryOutboxStore(data));
    await fireEvent.press(screen.getByTestId(TEST_IDS.findPlaces));
    expect(await screen.findByText(/Location is off for MyFoodLog/)).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.addPlaceYourself)).toBeTruthy();
  });
});
