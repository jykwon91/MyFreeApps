import { APPS, GROCERIES, UNSORTED, entryOf } from "@myquicklist/api-client/__tests__/fixtures/quickListFixtures";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import CaptureScreen from "../src/features/capture/CaptureScreen";
import ListsScreen from "../src/features/lists/ListsScreen";
import { entryPage } from "./support/entryPage";
import { resetMockParams } from "./support/mockRouter";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => jest.requireActual("./support/mockRouter").MOCK_ROUTER);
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

const JOURNEY = entryOf({ id: "e1", client_id: "c1", text: "Journey", list_id: UNSORTED.id, category_status: "failed", category_error: null });
const GUESSED = entryOf({
  id: "e3",
  client_id: "c3",
  text: "Orbit",
  list_id: UNSORTED.id,
  category_status: "failed",
  category_error: "low_confidence",
  suggested_list_id: GROCERIES.id,
});
const FILED = entryOf({ id: "e2", client_id: "c2", text: "oat milk", list_id: GROCERIES.id, category_status: "sorted" });

let sent: SentRequest[];
let lists = [UNSORTED, APPS, GROCERIES];
let moveStatus = 200;
let movedTo: string | null = null;
let withGuess = false;

/** The note as the server holds it: on Unsorted until a move is accepted. */
function current() {
  return movedTo === null ? JOURNEY : { ...JOURNEY, list_id: movedTo, category_status: "corrected" as const };
}

beforeEach(() => {
  resetMockParams();
  lists = [UNSORTED, APPS, GROCERIES];
  moveStatus = 200;
  movedTo = null;
  withGuess = false;
  sent = serve({
    "GET /lists": () => ({ status: 200, data: lists.map((list) => (list.id === UNSORTED.id ? { ...UNSORTED, open_count: 1 } : list)) }),
    "GET /entries": (_body, params) => ({ status: 200, data: params.list_id === UNSORTED.id || params.list_id === undefined ? entryPage(current(), FILED, ...(withGuess ? [GUESSED] : [])) : entryPage() }),
    "PATCH /entries/e3": () => ({ status: 200, data: { ...GUESSED, list_id: GROCERIES.id, category_status: "corrected" } }),
    "PATCH /entries/e1": (body) => {
      if (moveStatus !== 200) return { status: 500, data: {} };
      movedTo = String(body.list_id);
      return { status: 200, data: current() };
    },
  });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("Unsorted quick pick", () => {
  it("files an Unsorted note in one tap, says so, and then drops the row", async () => {
    await renderScreen(<CaptureScreen />);
    await screen.findByText("Journey");
    expect(screen.getAllByTestId("entry-quick-pick")).toHaveLength(1);
    expect(screen.queryByLabelText("Move to Unsorted")).toBeNull();
    expect(screen.getByLabelText("Move to App ideas").props.accessibilityRole).toBe("button");

    await fireEvent.press(screen.getByLabelText("Move to App ideas"));

    await waitFor(() => expect(screen.getByText("Moved to App ideas.")).toBeTruthy());
    expect(sent.find((request) => request.route === "PATCH /entries/e1")?.body).toEqual({ list_id: APPS.id });
    expect(screen.queryByTestId("entry-quick-pick")).toBeNull();
  });

  it("keeps Try sorting again beside the chip", async () => {
    await renderScreen(<CaptureScreen />);
    await screen.findByText("Journey");
    expect(screen.getByText("Try sorting again")).toBeTruthy();
  });

  it("shows no row on a filed note", async () => {
    await renderScreen(<CaptureScreen />);
    await screen.findByText("oat milk");
    const rows = screen.getAllByTestId("entry-row");
    const filed = rows.find((row) => within(row).queryByText("oat milk") !== null);
    expect(filed).toBeTruthy();
    expect(within(filed!).queryByTestId("entry-quick-pick")).toBeNull();
    const unsorted = rows.find((row) => within(row).queryByText("Journey") !== null);
    expect(within(unsorted!).getByTestId("entry-quick-pick")).toBeTruthy();
  });

  it("offers a guessed list once: the guess chip stays one tap and the row leaves that list out", async () => {
    withGuess = true;
    await renderScreen(<CaptureScreen />);
    await screen.findByText("Orbit");
    const row = screen.getAllByTestId("entry-row").find((candidate) => within(candidate).queryByText("Orbit") !== null)!;
    expect(within(row).getAllByLabelText("Move to Groceries")).toHaveLength(1);
    expect(within(row).getByLabelText("Move to App ideas")).toBeTruthy();
    expect(within(within(row).getByTestId("entry-quick-pick")).queryByLabelText("Move to Groceries")).toBeNull();

    await fireEvent.press(within(row).getByLabelText("Move to Groceries"));
    await waitFor(() => expect(sent.find((request) => request.route === "PATCH /entries/e3")?.body).toEqual({ list_id: GROCERIES.id }));
  });

  it("puts the note back with an error toast, and keeps the row, when the move is refused", async () => {
    moveStatus = 500;
    await renderScreen(<CaptureScreen />);
    await screen.findByText("Journey");
    await fireEvent.press(screen.getByLabelText("Move to Groceries"));
    await waitFor(() => expect(screen.getByText("Couldn't move it. Try again.")).toBeTruthy());
    expect(screen.getByLabelText("Move to Groceries")).toBeTruthy();
  });

  it("offers the same row on the Lists tab's Unsorted list", async () => {
    await renderScreen(<ListsScreen />);
    await fireEvent.press(await screen.findByRole("tab", { name: "Unsorted, 1 open" }));
    await fireEvent.press(await screen.findByLabelText("Move to App ideas"));
    await waitFor(() => expect(sent.find((request) => request.route === "PATCH /entries/e1")?.body).toEqual({ list_id: APPS.id }));
  });
});
