import { APPS, GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { ToastProvider } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import type { ReactNode } from "react";
import { AppState, Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import DeferredDeleteProvider from "../src/features/entries/DeferredDeleteProvider";
import OutboxProvider from "../src/features/outbox/OutboxProvider";
import ListsScreen from "../src/features/lists/ListsScreen";
import { makeStore } from "../src/lib/store";
import { entryPage } from "./support/entryPage";

jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const MILK = entryOf({ id: "e1", client_id: "c1", text: "oat milk", list_id: GROCERIES.id, category_status: "sorted" });

function Providers({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={makeStore()}>
        <ToastProvider bottomOffset={0}>
          <OutboxProvider>
            <DeferredDeleteProvider>{children}</DeferredDeleteProvider>
          </OutboxProvider>
        </ToastProvider>
      </Provider>
    </GestureHandlerRootView>
  );
}

beforeEach(() => {
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  serve({
    "GET /lists": () => ({ status: 200, data: [UNSORTED, APPS, { ...GROCERIES, open_count: 1 }] }),
    "GET /entries": (_body, params) => ({ status: 200, data: params.q === "milk" ? entryPage(MILK) : entryPage() }),
  });
});

// With the real router, not a mock: the search lives in the field and in ?q=, and clearing one must not be undone
// by the other (the route still saying "milk" for a moment, or the search answering late).
it("clears a search for good through the real router: the field, ?q= and the results", async () => {
  await renderRouter(
    {
      "(app)/(tabs)/_layout": TabsLayout,
      "(app)/(tabs)/index": () => <Text>capture</Text>,
      "(app)/(tabs)/lists": ListsScreen,
      "(app)/(tabs)/more": () => <Text>more</Text>,
    },
    { initialUrl: "/lists", wrapper: Providers },
  );
  await screen.findByText("Groceries 1");
  await fireEvent.changeText(screen.getByLabelText("Search all lists"), "milk");
  expect(await screen.findByText("oat milk")).toBeTruthy();
  await waitFor(() => expect(screen).toHaveSearchParams({ list: APPS.id, q: "milk" }));

  await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
  expect(screen.getByLabelText("Search all lists").props.value).toBe("");
  await waitFor(() => expect(screen).toHaveSearchParams({ list: APPS.id }));
  expect(screen.getByLabelText("Search all lists").props.value).toBe("");
  expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  expect(screen.queryByText("oat milk")).toBeNull();
});
