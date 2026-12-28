import { GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { forgetFocusedFields, lastFocusedField } from "@platform/mobile/test-support/focusedField";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { AppState, Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import AppLayout from "../app/(app)/_layout";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import RootStack from "../src/features/account/RootStack";
import { makeStore } from "../src/lib/store";
import { entryPage } from "./support/entryPage";

jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-crypto", () => ({ randomUUID: () => "uuid-1" }));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
}));

// A session that starts signed out and signs in when the test says, as the sign-in screen's does.
const SIGNED_OUT = { status: "signedOut" };
const SIGNED_IN = { status: "signedIn", email: "a@example.com", sessionId: "s" };
let state: { status: string } = SIGNED_OUT;
const listeners = new Set<() => void>();
const SESSION = {
  start: async () => {},
  signOut: async () => ({ serverReached: true }),
  getState: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
} as unknown as MobileSession;

const store = makeStore();
const routes = {
  _layout: () => (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <SessionProvider session={SESSION}>
          <RootStack />
        </SessionProvider>
      </Provider>
    </GestureHandlerRootView>
  ),
  "sign-in": () => <Text>sign-in screen</Text>,
  "(app)/_layout": AppLayout,
  "(app)/(tabs)/_layout": TabsLayout,
  "(app)/(tabs)/index": CaptureScreen,
  "(app)/(tabs)/lists": () => <Text>lists screen</Text>,
  "(app)/(tabs)/more": () => <Text>more screen</Text>,
};

let sent: SentRequest[];
const SAVED = entryOf({ id: "saved-1", client_id: "uuid-1", text: "milk", category_status: "pending" });
let isSaved = false;

beforeEach(() => {
  // Signing in happens with the app in front.
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  sent = serve({
    "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
    "GET /entries": () => ({ status: 200, data: isSaved ? entryPage(SAVED) : entryPage() }),
    "POST /entries": () => {
      isSaved = true;
      return { status: 201, data: SAVED };
    },
  });
});

// A relaunch starts signed in and its first tab is told it has focus; signing in swaps the screens under the guard,
// and the first tab then shown was never told, so it neither opened the keyboard nor looked again at a note being sorted.
it("opens the keyboard and keeps checking a note being sorted on the first screen after signing in", async () => {
  await renderRouter(routes, { initialUrl: "/sign-in" });
  expect(screen.getByText("sign-in screen")).toBeTruthy();
  forgetFocusedFields();

  await act(async () => {
    state = SIGNED_IN;
    listeners.forEach((listener) => listener());
  });
  const field = await screen.findByLabelText("What's on your mind?");
  await waitFor(() => expect(lastFocusedField()).toBe("What's on your mind?"));

  await fireEvent.changeText(field, "milk");
  await fireEvent.press(screen.getByTestId("capture-save"));
  await waitFor(() => expect(sent.some((request) => request.route === "POST /entries")).toBe(true));
  // Saving reloads the recent notes once; after that, only the 2 s look at a note being sorted asks again.
  await waitFor(() => expect(screen.getByText("milk")).toBeTruthy());
  const looks = () => sent.filter((request) => request.route === "GET /entries").length;
  const before = looks();
  await waitFor(() => expect(looks()).toBeGreaterThan(before), { timeout: 10_000 });
}, 20_000);
