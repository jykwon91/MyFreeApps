import { GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import * as Haptics from "expo-haptics";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import { entryPage } from "./support/entryPage";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]), router: { navigate: jest.fn(), setParams: jest.fn() } };
});
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
let mockIds = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${++mockIds}` }));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
}));

const FILED = entryOf({ id: "e1", client_id: "c1", text: "oat milk", list_id: GROCERIES.id, category_status: "sorted" });

let sent: SentRequest[];
let saveStatus = 201;
let deleted = false;
let answered: Promise<void> = Promise.resolve();

function routes() {
  return serve({
    "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
    "GET /entries": async () => {
      await answered;
      return { status: 200, data: deleted ? entryPage() : entryPage(FILED) };
    },
    "POST /entries": (body) => ({ status: saveStatus, data: entryOf({ id: "e2", client_id: String(body.client_id), text: String(body.text) }) }),
    "PATCH /entries/e1": (body) => ({ status: 200, data: { ...FILED, ...body } }),
    "DELETE /entries/e1": () => {
      deleted = true;
      return { status: 204 };
    },
  });
}

/** Tells every AppState listener the app moved to `state`, as the phone does. */
function moveApp(state: AppStateStatus): void {
  for (const [type, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
    if (type === "change") (listener as (next: AppStateStatus) => void)(state);
  }
}

function field() {
  return screen.getByLabelText("What's on your mind?");
}

function noteText() {
  return screen.getByText("oat milk");
}

beforeEach(() => {
  mockIds = 0;
  saveStatus = 201;
  deleted = false;
  answered = Promise.resolve();
  sent = routes();
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe("CaptureScreen", () => {
  it("shows a skeleton first, then the recent notes with the chip saying where each was filed", async () => {
    let answer = () => {};
    answered = new Promise((resolve) => {
      answer = resolve;
    });
    await renderScreen(<CaptureScreen />);
    // Hidden from screen readers, which hear the heading and then the notes.
    expect(screen.getByTestId("entry-rows-skeleton", { includeHiddenElements: true })).toBeTruthy();
    answer();
    expect(await screen.findByText("oat milk")).toBeTruthy();
    expect(screen.getByLabelText("Groceries: move to another list")).toBeTruthy();
    // The counter is for the eye; a screen reader hears it in the field's hint.
    expect(screen.getByText("0 / 10,000", { includeHiddenElements: true })).toBeTruthy();
    expect(field().props.accessibilityHint).toBe("0 / 10,000");
  });

  it("saves only from the button: the box clears, the phone buzzes and it says Saved", async () => {
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.changeText(field(), "call the dentist\nbefore Friday");
    expect(field().props.accessibilityHint).toBe("30 / 10,000");
    await fireEvent.press(screen.getByTestId("capture-save"));

    await waitFor(() => expect(field().props.value).toBe(""));
    const posts = sent.filter((request) => request.route === "POST /entries");
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toMatchObject({ text: "call the dentist\nbefore Friday", client_id: "uuid-1" });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  });

  it("keeps the words after a failed save, says so, and sends the same capture again", async () => {
    saveStatus = 500;
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.changeText(field(), "eggs");
    await fireEvent.press(screen.getByTestId("capture-save"));

    expect(await screen.findByRole("alert", { name: "Couldn't save. Your note is still in the box, so press Save to try again." })).toBeTruthy();
    expect(field().props.value).toBe("eggs");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

    saveStatus = 201;
    await fireEvent.press(screen.getByTestId("capture-save"));
    await waitFor(() => expect(field().props.value).toBe(""));
    const ids = sent.filter((request) => request.route === "POST /entries").map((request) => request.body.client_id);
    expect(ids).toEqual(["uuid-1", "uuid-1"]);
  });

  it("says a paste that didn't fit was cut", async () => {
    await renderScreen(<CaptureScreen />);
    await fireEvent.changeText(field(), "x".repeat(10_050));
    expect(field().props.value).toHaveLength(10_000);
    expect(screen.getByText("Only the first 10,000 characters fit, so the rest of that paste was left out.")).toBeTruthy();
  });

  it("moves a note from the chip's sheet", async () => {
    await renderScreen(<CaptureScreen />);
    await fireEvent.press(await screen.findByLabelText("Groceries: move to another list"));
    expect(screen.getByText("Move to…")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Unsorted" }));

    await waitFor(() => expect(sent.some((request) => request.route === "PATCH /entries/e1")).toBe(true));
    expect(sent.find((request) => request.route === "PATCH /entries/e1")?.body).toEqual({ list_id: UNSORTED.id });
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });

  it("deletes without asking, offers Undo, and sends nothing once undone", async () => {
    jest.useFakeTimers();
    await renderScreen(<CaptureScreen />);
    await act(async () => fireEvent(await screen.findByText("oat milk"), "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(screen.queryByText("oat milk")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(noteText()).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(20_000));
    expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(false);
  });

  it("sends the delete once the Undo toast's time is up", async () => {
    jest.useFakeTimers();
    await renderScreen(<CaptureScreen />);
    await act(async () => fireEvent(await screen.findByText("oat milk"), "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(false);

    await act(async () => jest.advanceTimersByTime(6_000));
    await waitFor(() => expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(true));
    expect(screen.queryByText("oat milk")).toBeNull();
  });

  it("gives each row its actions for a screen reader, so the swipe is never the only way", async () => {
    await renderScreen(<CaptureScreen />);
    const actions = (await screen.findByText("oat milk")).props.accessibilityActions as { label: string }[];
    expect(actions.map((action) => action.label)).toEqual(["Move", "Mark done", "Delete"]);
  });

  it("sends a waiting delete as soon as the app goes to the background", async () => {
    await renderScreen(<CaptureScreen />);
    await act(async () => fireEvent(await screen.findByText("oat milk"), "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(false);

    await act(async () => moveApp("background"));
    await waitFor(() => expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(true));
  });
});
