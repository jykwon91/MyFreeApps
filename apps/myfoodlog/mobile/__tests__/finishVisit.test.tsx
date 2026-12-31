import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { TEST_IDS } from "../src/constants/testIds";
import FinishVisitScreen from "../src/features/finishVisit/FinishVisitScreen";
import { finishNudge } from "../src/services/nudge/nudgeService";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({
  router: { canGoBack: () => false, back: jest.fn(), replace: jest.fn() },
  usePreventRemove: jest.fn(),
  useRouter: () => ({ push: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("../src/services/nudge/nudgeService", () => ({ finishNudge: jest.fn().mockResolvedValue(undefined) }));
// The phone's recognizer isn't what is under test here: the words it would hand on are.
let hearWords: (words: string) => void = () => undefined;
jest.mock("../src/hooks/useDishVoice", () => ({
  useDishVoice: (onFinal: (words: string) => void) => {
    hearWords = onFinal;
    return { phase: "idle", heard: "", seconds: 0, failure: null, isSupported: true, start: jest.fn(), stop: jest.fn(), cancel: jest.fn() };
  },
}));

const WORDS = "We had the sample noodles and they were great, the soup was fine, would go back";
const VISIT = {
  id: "v1", client_id: "vc1", place_id: "p1", visited_at: "2026-12-30T18:00:00Z", local_tz: "America/Chicago", left_at: null, reaction: null,
  would_return: null, notes: null, nudge_sent_at: null, nudge_dismissed_at: null, created_at: "x", updated_at: "x",
  place_name: "Sample Noodle House", dishes: [{ id: "d0", client_id: "dc0", visit_id: "v1", name: "Sample tea", reaction: null, order_again: null, source: "manual", created_at: "x", updated_at: "x" }], media: [],
};
const PLACE = { id: "p1", client_id: "pc1", provider: "osm", provider_ref: "node/1", name: "Sample Noodle House", address: null, cuisine: null, lat: 1, lng: 2, list_state: null, never_nudge: false, created_at: "x", updated_at: "x" };
const SUGGESTIONS = {
  dishes: [
    { name: "Sample noodles", reaction: "loved", order_again: true },
    { name: "Sample soup", reaction: "fine", order_again: null },
  ],
  would_return: "loved",
  notes: "Busy at noon",
};

let sent: SentRequest[];
let isConnected: boolean;

function routes(overrides: Parameters<typeof serve>[0] = {}): void {
  sent = serve({
    "GET /visits": () => ({ status: 200, data: { items: [VISIT], next_cursor: null } }),
    "GET /places/p1": () => ({ status: 200, data: PLACE }),
    "POST /visits/extract-dishes": () => ({ status: 200, data: SUGGESTIONS }),
    "PATCH /visits/v1": (body) => ({ status: 200, data: { ...VISIT, ...body } }),
    "POST /dishes": (body) => ({ status: 201, data: { id: `srv-${String(body.client_id)}`, ...body } }),
    ...overrides,
  });
}

async function speak(words: string): Promise<void> {
  await act(async () => {
    hearWords(words);
  });
}

beforeEach(() => {
  isConnected = true;
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    listener({ isConnected } as NetInfoState);
    return jest.fn();
  });
  routes();
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

async function openVisit(): Promise<void> {
  await renderScreen(<FinishVisitScreen visitClientId="vc1" />);
  await screen.findByText("Sample Noodle House");
  await screen.findByText("Remind me to finish visits here");
}

describe("finishing a visit by voice", () => {
  it("sends the words and the place name to be turned into dishes, and shows what comes back for editing, saving nothing yet", async () => {
    await openVisit();

    await speak(WORDS);

    expect(await screen.findByDisplayValue("Sample noodles")).toBeTruthy();
    expect(screen.getByDisplayValue("Sample soup")).toBeTruthy();
    expect(sent.find((request) => request.route === "POST /visits/extract-dishes")?.body).toEqual({ transcript: WORDS, place_name: "Sample Noodle House" });
    // Looked over, not saved: no dish or visit write until Save.
    expect(sent.filter((request) => request.route === "POST /dishes" || request.route === "PATCH /visits/v1")).toEqual([]);
    expect(screen.getByDisplayValue("Busy at noon")).toBeTruthy();
    expect(screen.getByText("Found 2 dishes. Check them, then save.")).toBeTruthy();
    // The words themselves are not kept anywhere on the screen once they've become suggestions.
    expect(screen.queryByDisplayValue(WORDS)).toBeNull();
  });

  it("saves the dishes as edited, and the answers, only when Save is pressed, and ends the reminder", async () => {
    await openVisit();
    await speak(WORDS);
    const first = await screen.findByDisplayValue("Sample noodles");

    await fireEvent.changeText(first, "Sample noodles (spicy)");
    await fireEvent.press(screen.getByLabelText("Remove Sample soup"));
    await fireEvent.press(screen.getByTestId(TEST_IDS.finishSave));

    await waitFor(() => expect(finishNudge).toHaveBeenCalledWith("vc1"));
    const dishes = sent.filter((request) => request.route === "POST /dishes");
    expect(dishes).toHaveLength(1);
    expect(dishes[0].body).toMatchObject({ visit_id: "v1", name: "Sample noodles (spicy)", reaction: "loved", order_again: true });
    expect(sent.find((request) => request.route === "PATCH /visits/v1")?.body).toEqual({ notes: "Busy at noon", would_return: true });
    expect(screen.getByRole("alert", { name: "Visit updated." })).toBeTruthy();
  });

  it("never fills a would-return answer, or overwrites notes, that the owner already gave", async () => {
    await openVisit();
    await fireEvent.changeText(screen.getByTestId(TEST_IDS.finishNotes), "Loud");
    await fireEvent.press(screen.getByText("No, skip it"));

    await speak(WORDS);

    await screen.findByDisplayValue("Sample noodles");
    expect(screen.getByTestId(TEST_IDS.finishNotes).props.value).toBe("Loud\nBusy at noon");
    await fireEvent.press(screen.getByTestId(TEST_IDS.finishSave));
    await waitFor(() => expect(sent.some((request) => request.route === "PATCH /visits/v1")).toBe(true));
    expect(sent.find((request) => request.route === "PATCH /visits/v1")?.body).toEqual({ notes: "Loud\nBusy at noon", would_return: false });
  });

  it("keeps the words in Notes, and asks nothing of the server, when the phone is offline", async () => {
    isConnected = false;
    await openVisit();

    await speak(WORDS);

    await waitFor(() => expect(screen.getByTestId(TEST_IDS.finishNotes).props.value).toBe(WORDS));
    expect(sent.some((request) => request.route === "POST /visits/extract-dishes")).toBe(false);
    expect(screen.getByRole("alert", { name: "You're offline, so your words went into Notes. Add the dishes by hand, or try again with a signal." })).toBeTruthy();
  });

  it("keeps the words in Notes when the server can't make suggestions", async () => {
    routes({ "POST /visits/extract-dishes": () => ({ status: 500, data: {} }) });
    await openVisit();

    await speak(WORDS);

    await waitFor(() => expect(screen.getByTestId(TEST_IDS.finishNotes).props.value).toBe(WORDS));
    expect(screen.getByRole("alert", { name: "Couldn't pick out the dishes, so your words went into Notes. Add the dishes by hand." })).toBeTruthy();
  });

  it("says when the day's lookups are used up, and keeps the words", async () => {
    routes({ "POST /visits/extract-dishes": () => ({ status: 429, data: { detail: { code: "daily_cap_reached" } } }) });
    await openVisit();

    await speak(WORDS);

    await waitFor(() => expect(screen.getByTestId(TEST_IDS.finishNotes).props.value).toBe(WORDS));
    expect(screen.getByRole("alert", { name: "Today's voice lookups are used up, so your words went into Notes. Add the dishes by hand." })).toBeTruthy();
  });

  it("keeps the words in Notes when no dish was found in them", async () => {
    routes({ "POST /visits/extract-dishes": () => ({ status: 200, data: { dishes: [], would_return: null, notes: null } }) });
    await openVisit();

    await speak("Just a quick coffee");

    await waitFor(() => expect(screen.getByTestId(TEST_IDS.finishNotes).props.value).toBe("Just a quick coffee"));
  });

  it("keeps a dish that failed to save on the screen, so Save can be tried again", async () => {
    routes({ "POST /dishes": () => ({ status: 500, data: {} }) });
    await openVisit();
    await speak(WORDS);
    await screen.findByDisplayValue("Sample noodles");
    jest.mocked(finishNudge).mockClear();

    await fireEvent.press(screen.getByTestId(TEST_IDS.finishSave));

    expect(await screen.findByRole("alert", { name: "Some dishes didn't save. They're still here: try Save again." })).toBeTruthy();
    expect(screen.getByDisplayValue("Sample noodles")).toBeTruthy();
    expect(finishNudge).not.toHaveBeenCalled();
  });
});

describe("opening a visit", () => {
  it("shows the dishes already saved and the dish name's count from the start", async () => {
    await openVisit();

    expect(screen.getByText("Sample tea")).toBeTruthy();
    expect(screen.getAllByText("0 / 200", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(screen.getByText("0 / 4,000", { includeHiddenElements: true })).toBeTruthy();
  });

  it("keeps Save off until there is something to save", async () => {
    await openVisit();

    expect(screen.getByTestId(TEST_IDS.finishSave).props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByText("Add a dish, a note or an answer to save.")).toBeTruthy();
  });

  it("says a visit that isn't among the latest, or isn't on the server yet, can't be opened, with a way to check again", async () => {
    routes({ "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }) });
    await renderScreen(<FinishVisitScreen visitClientId="vc1" />);

    expect(await screen.findByText("Not on the server yet")).toBeTruthy();
    expect(screen.getByText("Check again")).toBeTruthy();
  });

  it("says the visit couldn't be loaded, with Try again", async () => {
    routes({ "GET /visits": () => ({ status: 500, data: {} }) });
    await renderScreen(<FinishVisitScreen visitClientId="vc1" />);

    expect(await screen.findByText("Couldn't load this visit.")).toBeTruthy();
  });

  it("takes down the reminder for the visit when it is opened", async () => {
    await openVisit();

    expect(finishNudge).toHaveBeenCalledWith("vc1");
  });
});
