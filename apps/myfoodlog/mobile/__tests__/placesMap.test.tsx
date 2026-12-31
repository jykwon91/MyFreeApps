import { lightColors } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { Alert, type AlertButton, Platform } from "react-native";
import { TEST_IDS } from "../src/constants/testIds";
import PlacesScreen from "../src/features/places/PlacesScreen";
import { animateToRegion } from "./support/mapMocks";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

function place(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id, client_id: `c-${id}`, provider: "osm", provider_ref: `node/${id}`, name: `Sample ${id}`, address: null, cuisine: null, lat: 10.1, lng: 20.2,
    list_state: null, never_nudge: false, created_at: "x", updated_at: "x", ...overrides,
  };
}

let sent: SentRequest[];

function servePlaces(pages: unknown[][]): void {
  sent = serve({
    "GET /places": (_body, params) => {
      const index = params.cursor === undefined ? 0 : Number(params.cursor);
      return { status: 200, data: { items: pages[index], next_cursor: index + 1 < pages.length ? String(index + 1) : null } };
    },
  });
}

async function openMap(): Promise<void> {
  await renderScreen(<PlacesScreen />);
  await fireEvent.press(await screen.findByText("Map"));
}

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("the Places tab's map", () => {
  it("draws a pin for each place with a position, coloured by its list, and says how many have none", async () => {
    servePlaces([[place("p1", { list_state: "go_back" }), place("p2", { list_state: "skip", lat: 11, lng: 21 }), place("p3", { lat: 12, lng: 22 }), place("p4", { lat: null, lng: null })]]);

    await openMap();

    expect((await screen.findByTestId(TEST_IDS.placePin("p1"))).props.accessibilityHint).toBe(lightColors.chartPositive);
    expect(screen.getByTestId(TEST_IDS.placePin("p2")).props.accessibilityHint).toBe(lightColors.chartNegative);
    expect(screen.getByTestId(TEST_IDS.placePin("p3")).props.accessibilityHint).toBe(lightColors.inputBorder);
    expect(screen.queryByTestId(TEST_IDS.placePin("p4"))).toBeNull();
    expect(screen.getByText("1 place has no position, so it isn't on the map. It's in the list.")).toBeTruthy();
    expect(screen.getByText("© OpenStreetMap contributors")).toBeTruthy();
  });

  it("opens the place when its pin is tapped", async () => {
    servePlaces([[place("p1", { list_state: "go_back" })]]);
    await openMap();

    await fireEvent.press(await screen.findByTestId(TEST_IDS.placePin("p1")));

    expect(mockPush).toHaveBeenCalledWith("/place/p1");
  });

  it("loads every page of places, not just the first, so every pin is there", async () => {
    servePlaces([[place("p1")], [place("p2", { lat: 11, lng: 21 })]]);

    await openMap();

    expect(await screen.findByTestId(TEST_IDS.placePin("p2"))).toBeTruthy();
    expect(sent.filter((request) => request.route === "GET /places")).toHaveLength(2);
    // The map opened on the first page's one pin; the second page's pin moved it to fit both.
    await waitFor(() => expect(animateToRegion).toHaveBeenCalledWith(expect.objectContaining({ latitude: expect.closeTo(10.55, 5) }), 0));
  });

  it("shows only the list that is chosen", async () => {
    servePlaces([[place("p1", { list_state: "go_back" })]]);
    await openMap();
    await screen.findByTestId(TEST_IDS.placePin("p1"));

    await fireEvent.press(screen.getByText("Skip"));

    await waitFor(() => expect(sent.some((request) => request.route === "GET /places" && request.params.list_state === "skip")).toBe(true));
  });

  it("says there is nothing to map when no place has a position", async () => {
    servePlaces([[place("p1", { lat: null, lng: null })]]);

    await openMap();

    expect(await screen.findByText("Nothing to show on the map")).toBeTruthy();
    expect(screen.queryByTestId(TEST_IDS.placesMap)).toBeNull();
  });

  it("says the places couldn't load, with Try again", async () => {
    sent = serve({ "GET /places": () => ({ status: 500, data: {} }) });

    await openMap();

    expect(await screen.findByText("Couldn't load your places on the map.")).toBeTruthy();
  });

  it("is the list only on Android, which has no map key: no List and Map switch", async () => {
    servePlaces([[place("p1")]]);
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      await renderScreen(<PlacesScreen />);
      expect(await screen.findByText("Sample p1")).toBeTruthy();
      expect(screen.queryByText("Map")).toBeNull();
      expect(screen.queryByTestId(TEST_IDS.placesMap)).toBeNull();
    } finally {
      platform.restore();
    }
  });
});

describe("Center on me", () => {
  beforeEach(() => {
    servePlaces([[place("p1")]]);
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true } as never);
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ coords: { latitude: 33.3, longitude: 44.4 } } as never);
  });

  it("looks once at where the phone is, moves the map there, and asks the phone for nothing else", async () => {
    await openMap();
    await screen.findByTestId(TEST_IDS.placesMap);

    await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));

    await waitFor(() => expect(animateToRegion).toHaveBeenCalledWith({ latitude: 33.3, longitude: 44.4, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400));
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    // Nothing the map shows follows or marks the owner: no user-location dot, and only the saved places' pins.
    expect(screen.queryByTestId("user-location")).toBeNull();
  });

  it("looks again, afresh, on a second tap", async () => {
    await openMap();
    await screen.findByTestId(TEST_IDS.placesMap);

    await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));
    await waitFor(() => expect(animateToRegion).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));

    await waitFor(() => expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(2));
  });

  it("explains first, then asks, when location hasn't been allowed yet", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
      (buttons as AlertButton[]).find((button) => button.text === "Continue")?.onPress?.();
    });
    await openMap();
    await screen.findByTestId(TEST_IDS.placesMap);

    await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));

    await waitFor(() => expect(animateToRegion).toHaveBeenCalledTimes(1));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it("says location is off, and doesn't move the map, when it was refused for good", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
    await openMap();
    await screen.findByTestId(TEST_IDS.placesMap);

    await act(async () => {
      await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));
    });

    expect(await screen.findByRole("alert", { name: "Location is off for MyFoodLog. Turn it on in Settings to center the map on you." })).toBeTruthy();
    expect(animateToRegion).not.toHaveBeenCalled();
  });

  it("says it couldn't find the owner when the phone gives no position", async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error("no fix"));
    await openMap();
    await screen.findByTestId(TEST_IDS.placesMap);

    await fireEvent.press(screen.getByTestId(TEST_IDS.centerOnMe));

    expect(await screen.findByRole("alert", { name: "Couldn't find where you are. Try again." })).toBeTruthy();
  });
});
