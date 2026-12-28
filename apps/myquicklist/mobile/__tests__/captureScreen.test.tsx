import { GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, AppState, Platform, type AppStateStatus } from "react-native";
import * as Haptics from "expo-haptics";
import { forgetFocusedFields, lastFocusedField } from "@platform/mobile/test-support/focusedField";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import ListsScreen from "../src/features/lists/ListsScreen";
import { entryPage } from "./support/entryPage";
import { resetMockParams, setScreenFocused } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => jest.requireActual("./support/mockRouter").MOCK_ROUTER);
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
let saveAnswered: Promise<void> = Promise.resolve();
let savedStatus: "pending" | "sorted" = "pending";

function routes() {
  return serve({
    "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
    "GET /entries": async () => {
      await answered;
      return { status: 200, data: deleted ? entryPage() : entryPage(FILED) };
    },
    "POST /entries": async (body) => {
      await saveAnswered;
      const id = `saved-${String(body.client_id)}`;
      return { status: saveStatus, data: entryOf({ id, client_id: String(body.client_id), text: String(body.text), category_status: savedStatus }) };
    },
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
  saveAnswered = Promise.resolve();
  savedStatus = "pending";
  resetMockParams();
  forgetFocusedFields();
  sent = routes();
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
  jest.restoreAllMocks();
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

  it("lowers the keyboard on any drag of the notes, on iOS too, where the note box sits between them and the keyboard", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    const list = screen.getByTestId("recent-entries");
    expect(list.props.keyboardDismissMode).toBe("on-drag");
    expect(list.props.keyboardShouldPersistTaps).toBe("handled");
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

  it("clears the box at once, so the next note can go while the first is still sending", async () => {
    let answerSaves = () => {};
    saveAnswered = new Promise((resolve) => {
      answerSaves = resolve;
    });
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.changeText(field(), "milk");
    await fireEvent.press(screen.getByTestId("capture-save"));
    expect(field().props.value).toBe("");
    expect(lastFocusedField()).toBe("What's on your mind?");

    await fireEvent.changeText(field(), "eggs");
    await fireEvent.press(screen.getByTestId("capture-save"));
    expect(field().props.value).toBe("");
    const posts = () => sent.filter((request) => request.route === "POST /entries");
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts().map((request) => request.body.text)).toEqual(["milk", "eggs"]);
    expect(posts()[1]?.body.client_id).not.toBe(posts()[0]?.body.client_id);

    await act(async () => answerSaves());
    await waitFor(() => expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2));
    expect(field().props.value).toBe("");
  });

  it("keeps a note that failed while newer words were typed apart from them, and tries it again as the same capture", async () => {
    saveStatus = 500;
    let answerSave = () => {};
    saveAnswered = new Promise((resolve) => {
      answerSave = resolve;
    });
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.changeText(field(), "milk");
    await fireEvent.press(screen.getByTestId("capture-save"));
    await fireEvent.changeText(field(), "eggs");
    forgetFocusedFields();

    await act(async () => answerSave());
    expect(await screen.findByRole("alert", { name: "Couldn't save. It's waiting above the box, so tap Try again." })).toBeTruthy();
    // Merged into "eggs" it would be a new capture, and the one that may have reached the server would be lost.
    expect(field().props.value).toBe("eggs");
    expect(lastFocusedField()).toBeUndefined();

    saveStatus = 201;
    await fireEvent.press(screen.getByRole("button", { name: "Try saving again: milk" }));
    await waitFor(() => expect(screen.queryByTestId("failed-captures")).toBeNull());
    const ids = sent.filter((request) => request.route === "POST /entries").map((request) => request.body.client_id);
    expect(ids).toEqual(["uuid-1", "uuid-1"]);
    expect(field().props.value).toBe("eggs");
  });

  it("shows the note as it is now in an open sheet: one sorted while it's open shows its new list", async () => {
    jest.useFakeTimers();
    const waiting = entryOf({ id: "e1", client_id: "c1", text: "oat milk", list_id: UNSORTED.id, category_status: "pending" });
    let isSorted = false;
    serve({
      "GET /lists": () => ({ status: 200, data: [UNSORTED, GROCERIES] }),
      "GET /entries": () => ({ status: 200, data: entryPage(isSorted ? FILED : waiting) }),
    });
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.press(screen.getByLabelText(/move to another list/));
    expect(screen.getByRole("radio", { name: "Unsorted" }).props.accessibilityState.checked).toBe(true);

    isSorted = true;
    await act(async () => {
      jest.advanceTimersByTime(2_000);
    });
    await waitFor(() => expect(screen.getByRole("radio", { name: "Groceries" }).props.accessibilityState.checked).toBe(true));
    expect(screen.getByRole("radio", { name: "Unsorted" }).props.accessibilityState.checked).toBe(false);
  });

  it("closes an open sheet when its note is deleted elsewhere", async () => {
    serve({
      "GET /lists": () => ({ status: 200, data: [{ ...GROCERIES, sort_order: -1 }, UNSORTED] }),
      "GET /entries": () => ({ status: 200, data: entryPage(FILED) }),
    });
    await renderScreen(
      <>
        <CaptureScreen />
        <ListsScreen />
      </>,
    );
    await waitFor(() => expect(screen.getAllByText("oat milk")).toHaveLength(2));
    await fireEvent.press(screen.getAllByLabelText("Groceries: move to another list")[0]!);
    expect(screen.getByText("Move to…")).toBeTruthy();
    await act(async () => fireEvent(screen.getAllByText("oat milk")[1]!, "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(screen.queryByText("Move to…")).toBeNull();
  });

  it("opens the keyboard on the note box when the tab shows again, and back from the background", async () => {
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    expect(lastFocusedField()).toBe("What's on your mind?");

    forgetFocusedFields();
    await act(async () => setScreenFocused(false));
    await act(async () => setScreenFocused(true));
    expect(lastFocusedField()).toBe("What's on your mind?");

    forgetFocusedFields();
    await act(async () => moveApp("background"));
    await act(async () => moveApp("active"));
    expect(lastFocusedField()).toBe("What's on your mind?");
  });

  it("says Saved only for a note that won't be sorted, since a sorted one says where it went", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    await fireEvent.changeText(field(), "milk");
    await fireEvent.press(screen.getByTestId("capture-save"));
    await waitFor(() => expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1));
    expect(announce.mock.calls.some(([text]) => text === "Saved.")).toBe(false);

    savedStatus = "sorted";
    await fireEvent.changeText(field(), "eggs");
    await fireEvent.press(screen.getByTestId("capture-save"));
    await waitFor(() => expect(announce.mock.calls.some(([text]) => text === "Saved.")).toBe(true));
  });

  it("hides a note deleted on one tab on the other too, with one Undo for both", async () => {
    serve({
      "GET /lists": () => ({ status: 200, data: [{ ...GROCERIES, sort_order: -1 }, UNSORTED] }),
      "GET /entries": () => ({ status: 200, data: deleted ? entryPage() : entryPage(FILED) }),
      "DELETE /entries/e1": () => {
        deleted = true;
        return { status: 204 };
      },
    });
    await renderScreen(
      <>
        <CaptureScreen />
        <ListsScreen />
      </>,
    );
    await waitFor(() => expect(screen.getAllByText("oat milk")).toHaveLength(2));
    await act(async () => fireEvent(screen.getAllByText("oat milk")[0]!, "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    expect(screen.queryAllByText("oat milk")).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);

    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getAllByText("oat milk")).toHaveLength(2);
  });

  it("asks for one delete only, however often the same note's Delete is pressed", async () => {
    await renderScreen(<CaptureScreen />);
    const note = await screen.findByText("oat milk");
    await act(async () => fireEvent(note, "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    await act(async () => fireEvent(note, "accessibilityAction", { nativeEvent: { actionName: "delete" } }));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(noteText()).toBeTruthy();
    expect(sent.some((request) => request.route === "DELETE /entries/e1")).toBe(false);
  });

  it("puts the keyboard back once the move sheet has closed", async () => {
    // Android says a sheet has closed as soon as it does; iOS waits on the Modal's own dismiss.
    jest.replaceProperty(Platform, "OS", "android");
    await renderScreen(<CaptureScreen />);
    await fireEvent.press(await screen.findByLabelText("Groceries: move to another list"));
    forgetFocusedFields();
    await fireEvent.press(screen.getByRole("radio", { name: "Groceries" }));
    await waitFor(() => expect(lastFocusedField()).toBe("What's on your mind?"));
    expect(sent.some((request) => request.route === "PATCH /entries/e1")).toBe(false);
  });
});
