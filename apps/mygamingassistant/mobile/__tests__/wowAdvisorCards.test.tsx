import { ADVICE_GROUPS, ADVISOR_COPY, ADVISOR_TAGLINE } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { useAdvisor } from "@mygamingassistant/api-client/wow/hooks/useAdvisor";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { ADVISOR_FLAGS_SHOWN, ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../src/constants/wowAdvisor";
import { MAP_MESSAGES } from "../src/constants/wowMap";
import { PRE_BIS_MESSAGES } from "../src/constants/wowPreBis";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { adviceOf, FRESHNESS, FULL_FLAG, plainFlag } from "../test-support/wowAdvisorFixtures";
import { ADVISOR_PAGE, forgetSettings, HIDDEN, selectTestCharacter, serveAdvisor } from "../test-support/wowAdvisorHarness";
import { memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";
import type { AdvisorState } from "@mygamingassistant/api-client/wow/types/advisor/advisorState";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/hooks/useAdvisor", () => ({ useAdvisor: jest.fn() }));

const T = ADVISOR_TEST_IDS;
const advisor = jest.mocked(useAdvisor);
let announce: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibilityWithOptions>;
let restore: () => void;

function ready(...flags: Parameters<typeof adviceOf>[0]): AdvisorState {
  return { status: "ready", advice: adviceOf(flags), freshness: FRESHNESS };
}

async function open(state: AdvisorState) {
  advisor.mockReturnValue(state);
  await renderApp(ADVISOR_PAGE);
  await screen.findByTestId(T.screen, HIDDEN);
}

const cards = () => screen.queryAllByTestId(T.card, HIDDEN);
const heading = (name: string) => screen.getByRole("header", { name, ...HIDDEN });

beforeAll(() => {
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
});

afterAll(() => announce.mockRestore());

beforeEach(() => {
  forgetSettings();
  selectTestCharacter();
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  restore = swapArchive(memoryArchive());
  serveAdvisor();
});
afterEach(() => restore());

describe("one advice card", () => {
  it("leads with its icon and title, says why, and names where the fact comes from", async () => {
    await open(ready(FULL_FLAG));
    const card = within(cards()[0]);
    expect(card.getByRole("header", { name: "Wear Dread Mage Hat", ...HIDDEN })).toBeTruthy();
    expect(card.getByText("It is 12.5 better than what is in your head slot.", HIDDEN)).toBeTruthy();
    expect(card.getByRole("button", { name: /^Game files: what this means/, ...HIDDEN })).toBeTruthy();
    expect(card.getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThanOrEqual(4);
  });

  it("shows what you get, with a name that opens the item", async () => {
    await open(ready(FULL_FLAG));
    const gets = within(screen.getByTestId(T.gets, HIDDEN));
    expect(gets.getByText("You get:", HIDDEN)).toBeTruthy();
    await fireEvent.press(gets.getByTestId(ITEM_SHEET_TEST_IDS.link, HIDDEN));
    expect(await screen.findByTestId(ITEM_SHEET_TEST_IDS.sheet, HIDDEN)).toBeTruthy();
  });

  it("shows what it replaces, each change as better or worse in words as well as colour, and the warning", async () => {
    await open(ready(FULL_FLAG));
    const replaces = within(screen.getByTestId(T.replaces, HIDDEN));
    expect(replaces.getByText(ADVISOR_COPY.replaces, HIDDEN)).toBeTruthy();
    expect(replaces.getByText("Rod of the Sleepwalker", HIDDEN)).toBeTruthy();
    expect(replaces.getByLabelText("+4 Intellect, better", HIDDEN)).toHaveTextContent("+4 Intellect");
    expect(replaces.getByLabelText("-2 Stamina, worse", HIDDEN)).toHaveTextContent("-2 Stamina");
    expect(replaces.getByText("Turns off a set bonus.", HIDDEN)).toBeTruthy();
  });

  it.each([
    ["an empty slot", { worn: null, changes: null }, ADVISOR_COPY.replacesEmptySlot("Head")],
    ["a worn piece whose stats aren't known", { worn: { id: 1155, name: "Rod of the Sleepwalker" }, changes: null }, ADVISOR_COPY.replacesStatsUnknown],
    ["a worn piece with the same stats", { worn: { id: 1155, name: "Rod of the Sleepwalker" }, changes: [] }, ADVISOR_COPY.replacesSameStats],
  ])("says so for %s", async (_name, patch, words) => {
    await open(ready(plainFlag("slot", { replaces: { slotLabel: "Head", warnings: [], ...patch } })));
    expect(within(screen.getByTestId(T.replaces, HIDDEN)).getByText(words, HIDDEN)).toBeTruthy();
  });

  it("numbers the steps and names what each one needs, with how many, a note, and where", async () => {
    await open(ready(FULL_FLAG));
    const steps = within(screen.getByTestId(T.steps, HIDDEN));
    expect(steps.getByText(ADVISOR_COPY.nextStep, HIDDEN)).toBeTruthy();
    expect(steps.getAllByText(/^\d\.$/, HIDDEN).map((n) => n.props.children)).toEqual(["1.", "2.", "3."]);
    expect(steps.getByText("Dread Mage Hat", HIDDEN)).toBeTruthy();
    expect(steps.getByText("x2", HIDDEN)).toBeTruthy();
    expect(steps.getByText("(from the bank)", HIDDEN)).toBeTruthy();
    expect(steps.getByText("Bolt of Linen Cloth", HIDDEN)).toBeTruthy();
    expect(steps.getByRole("link", { name: MAP_MESSAGES.placeDirectionsLabel("Goldshire, Elwynn Forest (42.1, 65.9)"), ...HIDDEN })).toBeTruthy();
    expect(steps.getByText(PRE_BIS_COPY.placeMissing, HIDDEN)).toBeTruthy();
  });

  it("opens a quest on the Quests screen", async () => {
    await open(ready(FULL_FLAG));
    await fireEvent.press(within(screen.getByTestId(T.steps, HIDDEN)).getByRole("link", { name: "Wanted: Hogger", ...HIDDEN }));
    expect(screen).toHavePathname("/wow-forever/quests/176");
  });

  it("links a recipe to the Recipes screen once the recipe book is in", async () => {
    await open(ready(FULL_FLAG));
    const link = await within(screen.getByTestId(T.steps, HIDDEN)).findByRole("link", { name: "Bolt of Linen Cloth", ...HIDDEN });
    await fireEvent.press(link);
    expect(screen).toHavePathname("/wow-forever/recipes");
  });

  it("says what isn't confirmed for Forever", async () => {
    await open(ready(FULL_FLAG));
    const note = within(screen.getByTestId(T.unconfirmed, HIDDEN));
    expect(note.getByText(ADVISOR_COPY.notConfirmed, HIDDEN)).toBeTruthy();
    expect(note.getByText("Forever may differ from Classic here.", HIDDEN)).toBeTruthy();
  });

  it("keeps the long list and the basis shut until asked, then opens and shuts them", async () => {
    await open(ready(FULL_FLAG));
    expect(screen.queryByText("Plain extra line", HIDDEN)).toBeNull();
    expect(screen.queryByText("Score 12.5 against 8", HIDDEN)).toBeNull();
    const more = screen.getByRole("button", { name: "Other recipes (2)", ...HIDDEN });
    expect(more.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(more);
    expect(screen.getByText("Plain extra line", HIDDEN)).toBeTruthy();
    expect(screen.getByText("Second extra line", HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: ADVISOR_COPY.basedOn, ...HIDDEN }));
    expect(screen.getByText("• Head: Rod of the Sleepwalker", HIDDEN)).toBeTruthy();
    expect(screen.getByText("• Score 12.5 against 8", HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Other recipes (2)", ...HIDDEN }));
    expect(screen.queryByText("Plain extra line", HIDDEN)).toBeNull();
  });

  it("opens a link to a screen the app has, and leaves a link to one it doesn't as plain words", async () => {
    await open(ready(FULL_FLAG));
    expect(screen.getByText("Shared map view", HIDDEN)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Shared map view", ...HIDDEN })).toBeNull();
    expect(screen.getByRole("link", { name: "Goal planner", ...HIDDEN })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Best gear", ...HIDDEN }));
    expect(screen).toHavePathname("/wow-forever/gear");
  });

  it("shows no block a card doesn't have", async () => {
    await open(ready(plainFlag("bare")));
    for (const id of [T.gets, T.replaces, T.unconfirmed]) expect(screen.queryByTestId(id, HIDDEN)).toBeNull();
    expect(screen.queryByRole("button", { name: ADVISOR_COPY.basedOn, ...HIDDEN })).toBeNull();
  });

  it("keeps every key unique, though the same item is named on several cards", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await open(ready(FULL_FLAG, { ...FULL_FLAG, id: "again", title: "Wear it again" }, plainFlag("a", { group: "quests" })));
      expect(error.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

describe("the groups", () => {
  const gold = Array.from({ length: 5 }, (_, i) => plainFlag(`gold-${i + 1}`));

  it("shows each group that has cards under its heading and note, in the website's order, and leaves out the others", async () => {
    await open(ready(plainFlag("p", { group: "progress" }), plainFlag("q", { group: "quests" }), plainFlag("g")));
    const shown = ADVICE_GROUPS.filter((group) => ["gold", "quests", "progress"].includes(group.id));
    expect(screen.getAllByTestId(T.group, HIDDEN).map((node) => within(node).getAllByRole("header", HIDDEN)[0].props.children)).toEqual(shown.map((group) => `${group.title} (1)`));
    expect(screen.getByText("Most gold first.", HIDDEN)).toBeTruthy();
    expect(screen.queryByRole("header", { name: /^Get stronger/, ...HIDDEN })).toBeNull();
  });

  it(`opens with ${ADVISOR_FLAGS_SHOWN} cards, then all of them and back, each said aloud and never when the screen opens`, async () => {
    await open(ready(...gold));
    expect(cards()).toHaveLength(ADVISOR_FLAGS_SHOWN);
    expect(heading("Make gold (5)")).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
    const more = screen.getByRole("button", { name: "Show 2 more in Make gold" });
    expect(more).toHaveTextContent("Show 2 more");
    expect(more.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(more);
    expect(cards()).toHaveLength(5);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith("2 more shown in Make gold", { queue: true });
    const fewer = screen.getByRole("button", { name: "Show fewer, Make gold" });
    expect(fewer).toHaveTextContent("Show fewer");
    expect(fewer.props.accessibilityState).toMatchObject({ expanded: true });
    await fireEvent.press(fewer);
    expect(cards()).toHaveLength(ADVISOR_FLAGS_SHOWN);
    expect(announce).toHaveBeenLastCalledWith("Fewer shown in Make gold", { queue: true });
  });

  it("has no show-more button for a group of three or fewer", async () => {
    await open(ready(...gold.slice(0, 3)));
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });

  it("says nothing was found, and what couldn't be checked, as the website does", async () => {
    advisor.mockReturnValue({ status: "ready", advice: adviceOf([], [{ id: "bags", title: "Bank gear", reason: "Add your bags first." }]), freshness: FRESHNESS });
    await renderApp(ADVISOR_PAGE);
    expect(await screen.findByTestId(T.empty, HIDDEN)).toHaveTextContent(ADVISOR_COPY.nothingToFlag);
    const unknowns = within(screen.getByTestId(T.unknowns, HIDDEN));
    expect(unknowns.getByRole("header", { name: ADVISOR_COPY.notChecked, ...HIDDEN })).toBeTruthy();
    expect(unknowns.getByText("Bank gear: Add your bags first.", HIDDEN)).toBeTruthy();
  });

  it("marks an old source in words as well as colour, and says there are none for a source it doesn't have", async () => {
    await open({ status: "ready", advice: adviceOf([plainFlag("g")]), freshness: { ...FRESHNESS, pricesAt: null } });
    const panel = within(screen.getByTestId(T.freshness, HIDDEN));
    expect(panel.getByText("Auction prices: Not available.", HIDDEN)).toBeTruthy();
    expect(panel.getByText("Bags and bank: Not uploaded yet.", HIDDEN)).toBeTruthy();
    expect(panel.getByText("Gear, quests, skills: Your last log out, 2 hours ago.", HIDDEN)).toBeTruthy();
  });
});

describe("the states around the advice", () => {
  it("asks for a character first, with a way to choose one, and shows no settings or files", async () => {
    forgetSettings();
    await open({ status: "no-character" });
    expect(within(screen.getByTestId(T.noCharacter, HIDDEN)).getByText(ADVISOR_COPY.noCharacter, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Advisor", ...HIDDEN })).toBeTruthy();
    expect(screen.queryByTestId(T.settings, HIDDEN)).toBeNull();
    expect(screen.queryByTestId(T.upload, HIDDEN)).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name: ADVISOR_COPY.findCharacter, ...HIDDEN }));
    expect(screen).toHavePathname("/wow-forever/character");
  });

  it("names the character and says what the page is for", async () => {
    await open(ready(plainFlag("g")));
    expect(screen.getByRole("header", { name: "Advisor: Test Character", ...HIDDEN })).toBeTruthy();
    expect(screen.getByText(ADVISOR_TAGLINE, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
    expect(screen.queryByLabelText(/^Your level/)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("draws an outline of the loaded screen with one busy label, and no advice, while it loads", async () => {
    await open({ status: "loading" });
    const outline = screen.getByLabelText(ADVISOR_MESSAGES.loading, HIDDEN);
    expect(outline.props.accessibilityRole).toBe("progressbar");
    expect(within(outline).getAllByTestId(T.skeletonCard, HIDDEN)).toHaveLength(ADVISOR_FLAGS_SHOWN);
    expect(within(outline).getByTestId(T.skeletonFreshness, HIDDEN)).toBeTruthy();
    expect(screen.queryAllByTestId(T.card, HIDDEN)).toHaveLength(0);
    expect(screen.queryByTestId(T.freshness, HIDDEN)).toBeNull();
  });

  it("says it couldn't work out the advice, and tries again in place", async () => {
    const retry = jest.fn();
    await open({ status: "error", retry, retrying: false });
    const problem = within(screen.getByTestId(T.loadProblem, HIDDEN));
    expect(problem.getByText(ADVISOR_COPY.loadError, HIDDEN)).toBeTruthy();
    await fireEvent.press(problem.getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
  });

  it("shows the retry as busy while it tries again", async () => {
    await open({ status: "error", retry: jest.fn(), retrying: true });
    const button = screen.getByRole("button", { name: RETRY_MESSAGES.retrying });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });
});

describe("reading out the advice after a change", () => {
  const settle = () => act(async () => jest.advanceTimersByTimeAsync(1000));

  it("says nothing when the screen opens", async () => {
    await open(ready(plainFlag("a"), plainFlag("b")));
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("to do"))).toEqual([]);
  });

  it("says how many things there are once a setting has changed the advice, and not the old advice", async () => {
    await open(ready(plainFlag("a")));
    advisor.mockReturnValue(ready(plainFlag("a"), plainFlag("b")));
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("to do"))).toEqual([["2 things to do.", { queue: true }]]);
  });

  it("waits for the new advice: nothing is said while the old advice is still up", async () => {
    await open(ready(plainFlag("a")));
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("to do"))).toEqual([]);
  });

  it("says one thing in the singular", async () => {
    await open(ready(plainFlag("a"), plainFlag("b")));
    advisor.mockReturnValue(ready(plainFlag("a")));
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await settle();
    expect(announce).toHaveBeenCalledWith("1 thing to do.", { queue: true });
  });
});

describe("opening the Advisor", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    advisor.mockReturnValue(ready(plainFlag("a")));
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Advisor, What your character should do next, ranked\./ }));
    expect(await screen.findByTestId(T.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(ADVISOR_PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("the ways in from other screens", () => {
  it("opens the Advisor from a link card on the character page", async () => {
    advisor.mockReturnValue(ready(plainFlag("a")));
    await renderApp("/wow-forever/character");
    const card = await screen.findByTestId(T.link, HIDDEN);
    expect(card).toHaveAccessibleName(`${ADVISOR_COPY.linkTitle} ${ADVISOR_TAGLINE}`);
    await fireEvent.press(card);
    expect(await screen.findByTestId(T.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(ADVISOR_PAGE);
  });

  it("opens it from the Pre-raid plan's note about what is ticked, when no bags are kept", async () => {
    await renderApp("/wow-forever/pre-bis");
    const link = await screen.findByRole("link", { name: PRE_BIS_MESSAGES.addBags, ...HIDDEN });
    await fireEvent.press(link);
    expect(screen).toHavePathname(ADVISOR_PAGE);
  });
});
