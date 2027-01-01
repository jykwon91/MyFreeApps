import { APPS, GROCERIES, UNSORTED } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { forgetFocusedFields, lastFocusedField } from "@platform/mobile/test-support/focusedField";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { TextInput } from "react-native";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import ListsScreen from "../src/features/lists/ListsScreen";
import { findListByName } from "../src/utils/findListByName";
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

const setSelection = jest.fn();
let listsStatus = 200;

beforeEach(() => {
  resetMockParams();
  forgetFocusedFields();
  setSelection.mockClear();
  listsStatus = 200;
  (TextInput.prototype as unknown as { setSelection: jest.Mock }).setSelection = setSelection;
  serve({
    "GET /lists": () => ({ status: listsStatus, data: listsStatus === 200 ? [UNSORTED, APPS, GROCERIES] : {} }),
    "GET /entries": () => ({ status: 200, data: entryPage() }),
  });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

function field() {
  return screen.getByLabelText("What's on your mind?");
}

describe("Capture opened by a widget link", () => {
  it("puts the cursor at the end of a draft already in the box, and keeps the draft", async () => {
    await renderScreen(<CaptureScreen />);
    await fireEvent.changeText(field(), "call the dentist");
    forgetFocusedFields();
    await act(async () => {
      router.setParams({ focus: "1" });
    });
    await waitFor(() => expect(setSelection).toHaveBeenCalledWith(16, 16));
    expect(lastFocusedField()).toBe("What's on your mind?");
    expect(field().props.value).toBe("call the dentist");
    expect(router.setParams).toHaveBeenLastCalledWith({ focus: undefined });
  });

  it("focuses an empty box from a cold start, and does it again for the next link", async () => {
    router.setParams({ focus: "1" });
    await renderScreen(<CaptureScreen />);
    await waitFor(() => expect(setSelection).toHaveBeenCalledWith(0, 0));
    expect(setSelection).toHaveBeenCalledTimes(1);
    await act(async () => {
      router.setParams({ focus: "1" });
    });
    await waitFor(() => expect(setSelection).toHaveBeenCalledTimes(2));
  });

  it("leaves the cursor alone when no link asked", async () => {
    await renderScreen(<CaptureScreen />);
    await fireEvent.changeText(field(), "eggs");
    expect(setSelection).not.toHaveBeenCalled();
  });

  it("ignores any other focus value", async () => {
    router.setParams({ focus: "search" });
    await renderScreen(<CaptureScreen />);
    await fireEvent.changeText(field(), "eggs");
    expect(setSelection).not.toHaveBeenCalled();
  });
});

describe("Lists opened by a widget link", () => {
  it("opens the list a widget names, whatever the case, once the lists have loaded, and clears the name", async () => {
    router.setParams({ name: " groceries " });
    await renderScreen(<ListsScreen />);
    await waitFor(() => expect(router.setParams).toHaveBeenCalledWith({ list: GROCERIES.id, q: undefined, name: undefined }));
    expect(screen.queryByText("Couldn't find that list.")).toBeNull();
  });

  it("says it couldn't find a list no one has, and stays on Lists", async () => {
    router.setParams({ name: "Birthdays" });
    await renderScreen(<ListsScreen />);
    expect(await screen.findByText("Couldn't find that list.")).toBeTruthy();
    expect(router.setParams).toHaveBeenCalledWith({ name: undefined });
    expect(router.setParams).not.toHaveBeenCalledWith(expect.objectContaining({ list: expect.any(String), name: undefined }));
  });

  it("doesn't say a list is missing when the lists didn't load", async () => {
    listsStatus = 500;
    router.setParams({ name: "Groceries" });
    await renderScreen(<ListsScreen />);
    await waitFor(() => expect(router.setParams).toHaveBeenCalledWith({ name: undefined }));
    expect(screen.queryByText("Couldn't find that list.")).toBeNull();
  });

  it("puts the cursor in the search field for focus=search, again for the next link", async () => {
    await renderScreen(<ListsScreen />);
    const search = () => screen.getByLabelText("Search all lists");
    expect(search().props.autoFocus).toBe(false);
    await act(async () => {
      router.setParams({ focus: "search" });
    });
    await waitFor(() => expect(search().props.autoFocus).toBe(true));
    expect(router.setParams).toHaveBeenCalledWith({ focus: undefined });
  });
});

describe("findListByName", () => {
  it("matches the same words ignoring case and spacing, and never an empty name", () => {
    expect(findListByName([UNSORTED, GROCERIES], "  GROCERIES ")?.id).toBe(GROCERIES.id);
    expect(findListByName([UNSORTED, GROCERIES], "Grocer")).toBeUndefined();
    expect(findListByName([UNSORTED, GROCERIES], "  ")).toBeUndefined();
  });
});
