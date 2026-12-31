import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import { Alert, type AlertButton } from "react-native";
import MoreScreen from "../src/features/more/MoreScreen";
import NudgeOpener from "../src/features/nudge/NudgeOpener";
import PlaceDetailScreen from "../src/features/places/PlaceDetailScreen";
import { isNudgeEnabled } from "../src/lib/nudgeStore";
import { changeNudgeEnabled, clearNudgeForSignOut, reconcileNudge } from "../src/services/nudge/nudgeService";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("../src/lib/nudgeStore", () => ({ isNudgeEnabled: jest.fn() }));
jest.mock("../src/services/nudge/nudgeService", () => ({
  canWatchForLeaving: jest.fn(() => true),
  changeNudgeEnabled: jest.fn(),
  clearNudgeForSignOut: jest.fn(),
  reconcileNudge: jest.fn(),
}));

const SIGNED_IN = { status: "signedIn", email: "a@example.com", sessionId: "s" };
const signOut = jest.fn(async () => ({ serverReached: true }));
const SESSION = { start: async () => {}, signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;
const PLACE = { id: "p1", client_id: "c1", provider: "osm", provider_ref: "node/1", name: "Sample Noodle House", address: null, cuisine: null, lat: 1, lng: 2, list_state: null, never_nudge: false, created_at: "x", updated_at: "x" };

let sent: SentRequest[];

beforeEach(() => {
  jest.mocked(isNudgeEnabled).mockResolvedValue(true);
  jest.mocked(changeNudgeEnabled).mockResolvedValue(undefined);
  jest.mocked(clearNudgeForSignOut).mockResolvedValue(undefined);
  jest.mocked(reconcileNudge).mockResolvedValue(undefined);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  sent = serve({
    "GET /places/p1": () => ({ status: 200, data: PLACE }),
    "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }),
    "PATCH /places/p1": (body) => ({ status: 200, data: { ...PLACE, ...body } }),
  });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

async function showMore(): Promise<void> {
  await renderScreen(
    <SessionProvider session={SESSION}>
      <MoreScreen />
    </SessionProvider>,
  );
}

describe("the reminders setting on More", () => {
  it("shows reminders on, and turning them off is saved at once and says so", async () => {
    await showMore();
    const row = await screen.findByRole("switch", { name: "Remind me to finish a visit" });
    await waitFor(() => expect(row.props.accessibilityState.checked).toBe(true));

    await fireEvent.press(row);

    expect(changeNudgeEnabled).toHaveBeenCalledWith(false);
    expect(await screen.findByRole("alert", { name: "Reminders are off." })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Remind me to finish a visit" }).props.accessibilityState.checked).toBe(false);
  });

  it("shows reminders off when they were turned off, and turning them on says so", async () => {
    jest.mocked(isNudgeEnabled).mockResolvedValue(false);
    await showMore();
    const row = await screen.findByRole("switch", { name: "Remind me to finish a visit" });
    await waitFor(() => expect(row.props.accessibilityState.checked).toBe(false));

    await fireEvent.press(row);

    expect(changeNudgeEnabled).toHaveBeenCalledWith(true);
    expect(await screen.findByRole("alert", { name: "Reminders are on." })).toBeTruthy();
  });

  it("puts the switch back and says so when the change couldn't be saved", async () => {
    jest.mocked(changeNudgeEnabled).mockRejectedValue(new Error("store unavailable"));
    await showMore();
    const row = await screen.findByRole("switch", { name: "Remind me to finish a visit" });
    await waitFor(() => expect(row.props.accessibilityState.checked).toBe(true));

    await fireEvent.press(row);

    expect(await screen.findByRole("alert", { name: "Couldn't change that setting. Try again." })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("switch", { name: "Remind me to finish a visit" }).props.accessibilityState.checked).toBe(true));
  });

  it("takes the waiting reminder down when the owner signs out", async () => {
    await showMore();
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];

    await act(async () => buttons.find((button) => button.text === "Sign out")?.onPress?.());

    await waitFor(() => expect(clearNudgeForSignOut).toHaveBeenCalledTimes(1));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("never reminding about a place", () => {
  it("shows a place as reminded about, and saying never is saved on the place at once", async () => {
    await renderScreen(<PlaceDetailScreen placeId="p1" />);
    const row = await screen.findByRole("switch", { name: "Remind me to finish visits here" });
    expect(row.props.accessibilityState.checked).toBe(true);

    await fireEvent.press(row);

    await waitFor(() => expect(sent.find((request) => request.route === "PATCH /places/p1")?.body).toEqual({ never_nudge: true }));
    expect(await screen.findByRole("alert", { name: "Saved." })).toBeTruthy();
  });

  it("shows a place with never_nudge set as off", async () => {
    sent = serve({ "GET /places/p1": () => ({ status: 200, data: { ...PLACE, never_nudge: true } }), "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }) });
    await renderScreen(<PlaceDetailScreen placeId="p1" />);

    const row = await screen.findByRole("switch", { name: "Remind me to finish visits here" });

    expect(row.props.accessibilityState.checked).toBe(false);
  });

  it("says it couldn't be saved when the server refuses", async () => {
    sent = serve({
      "GET /places/p1": () => ({ status: 200, data: PLACE }),
      "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }),
      "PATCH /places/p1": () => ({ status: 500, data: {} }),
    });
    await renderScreen(<PlaceDetailScreen placeId="p1" />);

    await fireEvent.press(await screen.findByRole("switch", { name: "Remind me to finish visits here" }));

    expect(await screen.findByRole("alert", { name: "Couldn't change that. Try again." })).toBeTruthy();
  });
});

describe("opening a tapped reminder", () => {
  function response(identifier: string, data: Record<string, unknown>): Notifications.NotificationResponse {
    return { notification: { request: { identifier, content: { data } } } } as unknown as Notifications.NotificationResponse;
  }

  it("opens the finish screen for the visit in it, once, and tidies old reminders on opening", async () => {
    const tapped = response("n1", { visitClientId: "vc1" });
    (Notifications as { useLastNotificationResponse: () => unknown }).useLastNotificationResponse = () => tapped;

    const view = await render(<NudgeOpener />);
    await view.rerender(<NudgeOpener />);

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/finish-visit", params: { clientId: "vc1" } });
    expect(reconcileNudge).toHaveBeenCalledTimes(1);
  });

  it("ignores a notification that isn't a reminder", async () => {
    const other = response("n2", { something: "else" });
    (Notifications as { useLastNotificationResponse: () => unknown }).useLastNotificationResponse = () => other;

    await render(<NudgeOpener />);

    expect(mockPush).not.toHaveBeenCalled();
  });
});
