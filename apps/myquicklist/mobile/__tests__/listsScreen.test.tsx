import { APPS, GROCERIES, UNSORTED, entryOf, listOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { forgetFocusedFields, lastFocusedField } from "@platform/mobile/test-support/focusedField";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { TextInput } from "react-native";
import ListsScreen from "../src/features/lists/ListsScreen";
import { entryPage } from "./support/entryPage";
import { resetMockParams } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => jest.requireActual("./support/mockRouter").MOCK_ROUTER);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
}));

const MILK = entryOf({ id: "e1", client_id: "c1", text: "oat milk", list_id: GROCERIES.id, category_status: "sorted" });
const APP_IDEA = entryOf({ id: "e2", client_id: "c2", text: "a recipe app with milk", list_id: APPS.id, category_status: "sorted" });
const GROCERIES_4 = { ...GROCERIES, open_count: 4 };

let sent: SentRequest[];
let listsStatus = 200;
let listsAnswered: Promise<void> = Promise.resolve();

function entriesFor(params: Record<string, unknown>) {
  if (params.q === "milk") return entryPage(MILK, APP_IDEA);
  if (params.list_id === GROCERIES.id && params.done !== "true" && params.done !== true) return entryPage(MILK);
  return entryPage();
}

async function openGroceries(): Promise<void> {
  await fireEvent.press(await screen.findByRole("tab", { name: "Groceries, 4 open" }));
  expect(await screen.findByText("oat milk")).toBeTruthy();
}

function entriesRequests(): SentRequest[] {
  return sent.filter((request) => request.route === "GET /entries");
}

beforeEach(() => {
  resetMockParams();
  listsStatus = 200;
  listsAnswered = Promise.resolve();
  sent = serve({
    "GET /lists": async () => {
      await listsAnswered;
      return { status: listsStatus, data: [UNSORTED, APPS, GROCERIES_4] };
    },
    "GET /entries": (_body, params) => ({ status: 200, data: entriesFor(params) }),
    "PATCH /entries/e1": (body) => ({ status: 200, data: { ...MILK, ...body } }),
  });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("ListsScreen", () => {
  it("shows each list with its open count and opens the first, then another when chosen", async () => {
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("Groceries 4")).toBeTruthy();
    expect(screen.getByLabelText("Groceries, 4 open")).toBeTruthy();
    // In sort order, with Unsorted last while it's empty: App ideas opens first.
    expect(await screen.findByText("Nothing here yet")).toBeTruthy();
    expect(router.setParams).toHaveBeenCalledWith({ list: APPS.id });

    await openGroceries();
    expect(router.setParams).toHaveBeenLastCalledWith({ list: GROCERIES.id, q: undefined });
    expect(entriesRequests().some((request) => request.params.list_id === GROCERIES.id)).toBe(true);
  });

  it("searches every list as you type, and keeps the search in the route", async () => {
    await renderScreen(<ListsScreen />);
    await screen.findByText("Groceries 4");
    await fireEvent.changeText(screen.getByLabelText("Search all lists"), "milk");

    expect(await screen.findByText("a recipe app with milk")).toBeTruthy();
    expect(router.setParams).toHaveBeenCalledWith({ q: "milk" });
    expect(screen.queryByText("Groceries 4")).toBeNull();
  });

  it("clears a search with its ✕: the field empties, the route drops it, the lists come back and the cursor stays", async () => {
    await renderScreen(<ListsScreen />);
    await screen.findByText("Groceries 4");
    await fireEvent.changeText(screen.getByLabelText("Search all lists"), "milk");
    expect(await screen.findByText("a recipe app with milk")).toBeTruthy();
    // Being typed in, the field has the cursor.
    jest.spyOn(TextInput.prototype, "isFocused").mockReturnValue(true);
    forgetFocusedFields();

    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByLabelText("Search all lists").props.value).toBe("");
    expect(lastFocusedField()).toBe("Search all lists");
    await waitFor(() => expect(router.setParams).toHaveBeenLastCalledWith({ q: undefined }));
    expect(await screen.findByText("Groceries 4")).toBeTruthy();
    expect(screen.queryByText("a recipe app with milk")).toBeNull();
  });

  it("says when a search finds nothing", async () => {
    await renderScreen(<ListsScreen />);
    await screen.findByText("Groceries 4");
    await fireEvent.changeText(screen.getByLabelText("Search all lists"), "zebra");
    expect(await screen.findByText('No notes match "zebra".')).toBeTruthy();
  });

  it("ticks a checklist note off and keeps it on screen until a reload", async () => {
    await renderScreen(<ListsScreen />);
    await openGroceries();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Done: oat milk" }));
    await waitFor(() => expect(sent.find((request) => request.route === "PATCH /entries/e1")?.body).toEqual({ done: true }));
    expect(screen.getByRole("checkbox", { name: "Done: oat milk" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("sends an empty list's owner to Capture", async () => {
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("Nothing here yet")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Capture" }));
    expect(router.navigate).toHaveBeenCalledWith("/");
  });

  it("says Unsorted is all sorted when nothing is waiting there", async () => {
    await renderScreen(<ListsScreen />);
    await fireEvent.press(await screen.findByRole("tab", { name: "Unsorted, 0 open" }));
    expect(await screen.findByText("All sorted")).toBeTruthy();
  });

  it("says when the lists won't load, with Try again", async () => {
    listsStatus = 500;
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("Couldn't load your lists. New notes still save and sync when the server is back.")).toBeTruthy();

    listsStatus = 200;
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Try again" })));
    expect(await screen.findByText("Groceries 4")).toBeTruthy();
  });

  it("shows a skeleton of the segments and rows while the lists load", async () => {
    let answer = () => {};
    listsAnswered = new Promise((resolve) => {
      answer = resolve;
    });
    await renderScreen(<ListsScreen />);
    expect(screen.getByTestId("list-tabs-skeleton", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("entry-rows-skeleton", { includeHiddenElements: true })).toBeTruthy();
    answer();
    expect(await screen.findByText("Groceries 4")).toBeTruthy();
  });

  it("says All done on a ticked-off checklist, whose button shows the done notes", async () => {
    const DONE = { ...MILK, done: true };
    sent = serve({
      "GET /lists": () => ({ status: 200, data: [listOf({ ...GROCERIES, open_count: 0 })] }),
      "GET /entries": (_body, params) => ({ status: 200, data: String(params.done) === "true" ? entryPage(DONE) : entryPage() }),
    });
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("All done")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show done" }));
    expect(await screen.findByText("oat milk")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hide done" })).toBeTruthy();
  });

  it("pulls to refresh on the lists' load error without trying to reload a list it never opened", async () => {
    listsStatus = 500;
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("Couldn't load your lists. New notes still save and sync when the server is back.")).toBeTruthy();
    await act(async () => {
      await expect(screen.getByTestId("list-entries").props.refreshControl.props.onRefresh()).resolves.toBeUndefined();
    });
    expect(entriesRequests()).toHaveLength(0);
  });
});
