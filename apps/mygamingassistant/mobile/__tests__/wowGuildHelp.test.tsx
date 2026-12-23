import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { EMPTY_ENCHANT_TEXT, ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GUILD_LIST_WINDOW, GUILD_SKELETON, GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { store } from "../src/lib/store";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";
import { testGuild } from "../test-support/wowGuildFixtures";
import { ENCHANT_NAMES, WORN_BRACERS, testHelpMember, testHelpResponse, testSimResponse } from "../test-support/wowGuildHelpFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

// The real files by default (a test that needs a load to fail says so); the item list is shared by every screen, so a failure is set per test.
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ ...jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData"), loadCraftingData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/clientItemsLoader", () => ({ ...jest.requireActual("@mygamingassistant/api-client/wow/lib/clientItemsLoader"), loadClientItems: jest.fn() }));

const mockSuspend = { help: false };
// The tab's code loads on demand; this holds it back for the one test that looks at what shows meanwhile.
jest.mock("../src/features/wow/guild/help/GuildHelp", () => {
  const actual = jest.requireActual<{ default: (props: unknown) => unknown }>("../src/features/wow/guild/help/GuildHelp");
  return {
    __esModule: true,
    default: (props: unknown) => {
      if (mockSuspend.help) throw new Promise(() => undefined);
      return actual.default(props);
    },
  };
});

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const HELP_PAGE = `${PAGE}?tab=help`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const HELP = `GET /wow/guilds/${GUILD_SLUG}/help`;
const SIM = `GET /wow/guilds/${GUILD_SLUG}/sim`;
const HIDDEN = { includeHiddenElements: true };
const ok = (data: unknown) => () => ({ status: 200, data });
const limited = (seconds: number): FakeRoute => () => ({ status: 429, data: { detail: "no" }, headers: { "retry-after": String(seconds) } });
const settle = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const cards = () => screen.getAllByTestId(GUILD_TEST_IDS.helpCard);
const requests = (sent: ReturnType<typeof serve>, route: string) => sent.filter((request) => request.route === route);
const crafting = jest.mocked(loadCraftingData);
const items = jest.mocked(loadClientItems);
let announce: jest.SpyInstance;

async function openHelp(routes: Record<string, FakeRoute> = {}, url = HELP_PAGE) {
  const sent = serve({ [ASK]: ok(testGuild()), [HELP]: ok(testHelpResponse()), [SIM]: ok({ members: [] }), ...routes });
  await renderApp(url);
  await screen.findByTestId(GUILD_TEST_IDS.help);
  return sent;
}

beforeAll(() => {
  configureWowPlatform(phoneWowPlatform);
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
});
afterAll(() => announce.mockRestore());

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  crafting.mockReset().mockImplementation(jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData);
  items.mockReset().mockImplementation(jest.requireActual("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems);
});

describe("the Help each other tab", () => {
  it("is the sixth tab, labelled in full and open from a link", async () => {
    await openHelp();
    expect(screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel ?? "")).toHaveLength(6);
    expect(screen.getByRole("tab", { name: "Help each other" }).props.accessibilityState.selected).toBe(true);
  });

  it("shows a card per member and slot once the guild's gear, the recipes and the items are in", async () => {
    await openHelp();
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    const [first] = cards();
    expect(within(first).getByText("Test Character 1")).toBeTruthy();
    expect(within(first).getByText("Enchant")).toBeTruthy();
    expect(within(first).getByText(ENCHANT_NAMES.minorStamina)).toBeTruthy();
    expect(within(first).getByText("Test Linen Bracers")).toBeTruthy();
    expect(within(first).getByText("Test Character 2")).toBeTruthy();
    expect(within(first).getByText("Enchanting 120/150")).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN)).toBeNull();
  });
});

describe("the filters", () => {
  it("keeps the match type in reach and folds the rest under Filters, with nothing set", async () => {
    await openHelp();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.getByRole("radio", { name: "Match type All" }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole("button", { name: /^Filters\./ }).props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpSummary)).toBeNull();
    expect(screen.queryByText("Level 60 only")).toBeNull();
  });

  it("opens the fold when a link sets a filter, counts it and says what is set", async () => {
    await openHelp({}, `${HELP_PAGE}&help_mode=pvp&help_l60=1`);
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.getByRole("button", { name: /^Filters \(2\)\./ }).props.accessibilityState.expanded).toBe(true);
    expect(screen.getByRole("radio", { name: "Score gear for PvP" }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole("checkbox", { name: /^Level 60 only/ }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: /^Filters \(2\)\./ }));
    expect(screen.getByTestId(GUILD_TEST_IDS.helpSummary)).toHaveTextContent("PvP · Level 60 only");
  });

  it("shows only the type picked, keeps it in the route, and says what is left when nothing matches", async () => {
    await openHelp();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(screen.getByRole("radio", { name: "Match type Gear upgrades" }));
    expect(await screen.findByText(GUILD_HELP_TEXT.noneForFilter)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
    expect(screen).toHaveSearchParams({ tab: "help", help_type: "gear" });
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(screen).toHaveSearchParams({ tab: "help" });
  });

  it("names the level filter when it hides every card", async () => {
    const onlyLevel30 = testHelpResponse().members.filter((member) => member.slug !== "test-character-1");
    await openHelp({ [HELP]: ok({ members: onlyLevel30 }) }, `${HELP_PAGE}&help_l60=1`);
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.noneForLevel)).toBeTruthy();
  });

  it("helps one member, picked from a sheet that lists everyone first as Everyone", async () => {
    await openHelp();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(screen.getByRole("button", { name: /^Filters\./ }));
    await fireEvent.press(screen.getByLabelText(new RegExp(`^${GUILD_HELP_TEXT.forLabel}`)));
    expect(await screen.findByRole("radio", { name: GUILD_HELP_TEXT.forEveryone })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Test Character 3" }));
    expect(screen).toHaveSearchParams({ tab: "help", help_for: "test-character-3" });
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(within(cards()[0]).getByText("Test Character 3")).toBeTruthy();
  });

  it("lists as Made by only members with a profession", async () => {
    await openHelp({}, `${HELP_PAGE}&help_by=test-character-2`);
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(screen.getByLabelText(new RegExp(`^${GUILD_HELP_TEXT.madeByLabel}`)));
    expect(await screen.findByRole("radio", { name: GUILD_HELP_TEXT.madeByAnyone })).toBeTruthy();
    expect(screen.getAllByRole("radio").map((each) => each.props.accessibilityLabel)).toEqual(expect.arrayContaining([GUILD_HELP_TEXT.madeByAnyone, "Test Character 2"]));
    expect(screen.queryByRole("radio", { name: "Test Character 1" })).toBeNull();
    expect(screen.getByTestId(GUILD_TEST_IDS.helpMadeBy)).toHaveTextContent(GUILD_HELP_TEXT.madeBySummary("Test Character 2", 2));
  });

  it("drops a member a link names who isn't in the guild, or isn't a crafter, from the route", async () => {
    await openHelp({}, `${HELP_PAGE}&help_for=nobody&help_by=test-character-1`);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(screen).toHaveSearchParams({ tab: "help" });
  });
});

describe("the ranking", () => {
  it("keeps the second best behind one line that opens it, and the details behind another, open as the list scrolls", async () => {
    await openHelp();
    const [card] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(card).getAllByTestId(GUILD_TEST_IDS.helpOption)).toHaveLength(1);
    const second = within(card).getByRole("button", { name: /^2nd best: / });
    expect(second.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(second);
    expect(within(card).getAllByTestId(GUILD_TEST_IDS.helpOption)).toHaveLength(2);
    expect(within(card).getAllByRole("button", { name: GUILD_HELP_PHONE_COPY.details })[0].props.accessibilityState.expanded).toBe(false);
  });

  it("keeps a fold open when its card leaves the list and comes back", async () => {
    await openHelp();
    const [card] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(within(card).getByRole("button", { name: /^2nd best: / }));
    await fireEvent.press(screen.getByRole("radio", { name: "Match type Gear upgrades" }));
    expect(await screen.findByText(GUILD_HELP_TEXT.noneForFilter)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters }));
    const [again] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(again).getByRole("button", { name: /^2nd best: / }).props.accessibilityState.expanded).toBe(true);
  });

  it("tells the cost as not known when prices didn't load, never as 0", async () => {
    await openHelp();
    const [card] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(card).queryByText(/Est\. cost/)).toBeNull();
    await fireEvent.press(within(card).getAllByRole("button", { name: GUILD_HELP_PHONE_COPY.details })[0]);
    expect(within(card).getAllByText(GUILD_HELP_PHONE_COPY.noPrice)).toHaveLength(1);
  });

  it("marks what is simulated, and ranks by it", async () => {
    await openHelp({ [SIM]: ok(testSimResponse()) });
    const [card] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(card).getByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
    expect(within(card).getByText("+1.2% DPS")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HELP_PHONE_COPY.rankedSummary }));
    expect(screen.getByText(new RegExp(GUILD_SIM_TEXT.explainer))).toBeTruthy();
  });

  it("says who is on quick picks and why, in the open for one note", async () => {
    await openHelp({ [SIM]: ok(testSimResponse()) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    const notes = within(screen.getByTestId(GUILD_TEST_IDS.helpNotes));
    expect(notes.getByText(/Test Character 2/)).toBeTruthy();
    expect(notes.getByText(/No simulation of their current gear yet/)).toBeTruthy();
    expect(notes.queryByRole("button")).toBeNull();
  });

  it("folds the notes for several members behind one line saying how many", async () => {
    const response = testHelpResponse();
    response.members.push(testHelpMember(4));
    await openHelp({ [HELP]: ok(response), [SIM]: ok(testSimResponse()) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    const notes = within(screen.getByTestId(GUILD_TEST_IDS.helpNotes));
    expect(notes.queryByText(/No simulation of their current gear yet/)).toBeNull();
    await fireEvent.press(notes.getByRole("button", { name: GUILD_SIM_TEXT.notesSummary(2) }));
    expect(notes.getAllByText(/No simulation of their current gear yet/)).toHaveLength(2);
  });

  it("lists the unenchanted slots that got no card, with why", async () => {
    const response = testHelpResponse();
    response.members[0].equipped.push({ slot: "NECK", item_id: 1003, name: "Test Bead Necklace", item_level: 10, inventory_type: "NECK", enchantments: [], permanently_enchanted: false });
    await openHelp({ [HELP]: ok(response) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    const block = within(await screen.findByTestId(GUILD_TEST_IDS.helpEmptySlots));
    expect(block.getByText(ENCHANT_APPLIER_TEXT.emptyHeading)).toBeTruthy();
    expect(block.getByText("Test Character 1")).toBeTruthy();
    expect(block.getByText("Neck")).toBeTruthy();
    expect(block.getByText(EMPTY_ENCHANT_TEXT.nobodyMakes, { exact: false })).toBeTruthy();
  });
});

describe("loading and failing", () => {
  const never = () => new Promise<never>(() => undefined);

  it("sketches the tab while the guild loads, as the screen's one busy region", async () => {
    serve({ [ASK]: never });
    await renderApp(HELP_PAGE);
    expect(await screen.findByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN)).toBeTruthy();
    expect(within(screen.getByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN)).getAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.helpCards);
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });

  it("sketches the chips, the filters line and the cards while the guild's gear loads, as one busy region", async () => {
    serve({ [ASK]: ok(testGuild()), [HELP]: never });
    await renderApp(HELP_PAGE);
    // The banner is the guild's own load being over: what is sketched now is the tab's.
    await screen.findByTestId(GUILD_TEST_IDS.banner);
    const sketch = screen.getByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN);
    expect(within(sketch).getAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.helpCards);
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.getByRole("progressbar", { name: GUILD_HELP_PHONE_COPY.loading })).toBeBusy();
  });

  it("sketches only the cards, under the filters, while the simulation loads", async () => {
    serve({ [ASK]: ok(testGuild()), [HELP]: ok(testHelpResponse()), [SIM]: never });
    await renderApp(HELP_PAGE);
    expect(await screen.findByTestId(GUILD_TEST_IDS.helpFilters)).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.helpCards);
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN)).toBeNull();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });

  it("sketches the tab, with the banner in place, while its code loads", async () => {
    mockSuspend.help = true;
    try {
      serve({ [ASK]: ok(testGuild()), [HELP]: ok(testHelpResponse()), [SIM]: ok({ members: [] }) });
      await renderApp(HELP_PAGE);
      expect(await screen.findByTestId(GUILD_TEST_IDS.banner)).toBeTruthy();
      expect(screen.getByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN)).toBeTruthy();
      expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    } finally {
      mockSuspend.help = false;
    }
  });

  it("says the gear didn't load and tries again where it is", async () => {
    let calls = 0;
    const sent = await openHelp({ [HELP]: () => (++calls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testHelpResponse() }) });
    expect(await screen.findByText(GUILD_HELP_PROBLEM)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(requests(sent, HELP)).toHaveLength(2);
    expect(screen.queryByText(GUILD_HELP_PROBLEM)).toBeNull();
  });

  it("keeps the cards when only the simulation failed, and tries it again from the notice", async () => {
    let calls = 0;
    await openHelp({ [SIM]: () => (++calls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testSimResponse() }) });
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(await screen.findByText(GUILD_SIM_TEXT.problem)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_SIM_TEXT.retry }));
    expect(await screen.findByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
    expect(screen.queryByText(GUILD_SIM_TEXT.problem)).toBeNull();
  });

  it("says the cards are from the last read, not that they are quick picks, when the simulation fails to refresh", async () => {
    let calls = 0;
    await openHelp({ [SIM]: () => (++calls === 1 ? { status: 200, data: testSimResponse() } : { status: 500, data: { detail: "no" } }) });
    expect(await screen.findByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
    expect(screen.queryByText(GUILD_HELP_PHONE_COPY.simRefreshProblem)).toBeNull();
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.simRefreshProblem)).toBeTruthy();
    expect(screen.queryByText(GUILD_SIM_TEXT.problem)).toBeNull();
    expect(screen.getByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
  });
});

describe("the other loads", () => {
  it("says the recipes didn't load, and reads them again from the notice", async () => {
    crafting.mockRejectedValueOnce(new Error("offline"));
    await openHelp();
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.craftingProblem)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(screen.queryByText(GUILD_HELP_PHONE_COPY.craftingProblem)).toBeNull();
  });

  it("says the item and gear data didn't load, and reads them again from the notice", async () => {
    items.mockRejectedValue(new Error("offline"));
    await openHelp();
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.itemsProblem)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
    items.mockImplementation(jest.requireActual("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
  });

  it("shows a failed pull to refresh over the cards from before, with a way to try again", async () => {
    let calls = 0;
    await openHelp({ [HELP]: () => (++calls === 2 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testHelpResponse() }) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.refreshProblem)).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    await settle(0);
    expect(screen.queryByText(GUILD_HELP_PHONE_COPY.refreshProblem)).toBeNull();
  });
});

describe("a long list", () => {
  const WEARERS = 30;

  it("draws the first cards and more as the list is scrolled", async () => {
    const wearers = Array.from({ length: WEARERS }, (_, index) => testHelpMember(index + 10, { equipped: [{ ...WORN_BRACERS }] }));
    await openHelp({ [HELP]: ok({ members: [...testHelpResponse().members.slice(1, 2), ...wearers] }) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(cards()).toHaveLength(GUILD_LIST_WINDOW.initialNumToRender);
    const list = screen.getByTestId(GUILD_TEST_IDS.help);
    const viewport = { width: 400, height: 800 };
    const content = { width: 400, height: 20_000 };
    await fireEvent(list, "layout", { nativeEvent: { layout: { x: 0, y: 0, ...viewport } } });
    await fireEvent(list, "contentSizeChange", content.width, content.height);
    await fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y: 6_000 }, contentSize: content, layoutMeasurement: viewport } });
    await settle(500);
    expect(cards().length).toBeGreaterThan(GUILD_LIST_WINDOW.initialNumToRender);
    expect(cards().length).toBeLessThan(WEARERS);
  });
});

describe("what the list says when it has nothing", () => {
  it("says nobody is in the guild's gear, with no filter to clear", async () => {
    await openHelp({ [HELP]: ok({ members: [] }) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.noMembers)).toBeTruthy();
    expect(screen.queryByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters })).toBeNull();
  });

  it("says there is nothing to help with, and offers no Clear when nothing is filtered", async () => {
    await openHelp({ [HELP]: ok({ members: testHelpResponse().members.slice(0, 1) }) });
    expect(await screen.findByText(GUILD_HELP_TEXT.noneAtAll)).toBeTruthy();
    expect(screen.queryByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters })).toBeNull();
  });

  it("clears the score mode with the rest, so Clear never leaves a filter set", async () => {
    await openHelp({}, `${HELP_PAGE}&help_mode=pvp&help_type=gear`);
    expect(await screen.findByText(GUILD_HELP_TEXT.noneForFilter)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(screen).toHaveSearchParams({ tab: "help" });
  });
});

describe("a 429", () => {
  it("holds the reads for the wait it names, counting down, then reads again by itself", async () => {
    let calls = 0;
    const sent = await openHelp({ [HELP]: () => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "3" } } : { status: 200, data: testHelpResponse() }) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("3 seconds"))).toBeTruthy();
    expect(screen.queryByText(GUILD_HELP_PROBLEM)).toBeNull();
    await settle(1000);
    expect(screen.getByText(GUILD_HELP_PHONE_COPY.held("2 seconds"))).toBeTruthy();
    expect(requests(sent, HELP)).toHaveLength(1);
    await settle(2000);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(requests(sent, HELP)).toHaveLength(2);
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpHeld)).toBeNull();
  });

  it("still reads the recipes again at once from Retry while the server reads wait", async () => {
    crafting.mockRejectedValueOnce(new Error("offline"));
    await openHelp({ [SIM]: limited(30) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.craftingProblem)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(screen.queryByText(GUILD_HELP_PHONE_COPY.craftingProblem)).toBeNull();
  });

  it("never shows the read the wait holds back as a failure when another read is retried", async () => {
    let helpCalls = 0;
    let simCalls = 0;
    const sent = await openHelp({
      [HELP]: () => (++helpCalls === 2 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testHelpResponse() }),
      [SIM]: () => (++simCalls === 2 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "3" } } : { status: 200, data: testSimResponse() }),
    });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.refreshProblem)).toBeTruthy();
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("3 seconds"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(screen.queryByText(GUILD_SIM_TEXT.problem)).toBeNull();
    await settle(3000);
    expect(await screen.findByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
    expect(screen.queryByText(GUILD_HELP_PHONE_COPY.refreshProblem)).toBeNull();
    expect(requests(sent, HELP)).toHaveLength(3);
    expect(requests(sent, SIM)).toHaveLength(3);
  });

  it("is told aloud once, not on every tick", async () => {
    await openHelp({ [HELP]: limited(3) });
    await screen.findByTestId(GUILD_TEST_IDS.helpHeld);
    await settle(2000);
    expect(announce.mock.calls.filter(([message]) => message === GUILD_HELP_PHONE_COPY.heldAnnouncement)).toHaveLength(1);
  });

  it("sends nothing for a pull to refresh while it waits, the guild's own read included", async () => {
    const sent = await openHelp({ [HELP]: limited(30) });
    await screen.findByTestId(GUILD_TEST_IDS.helpHeld);
    const before = { help: requests(sent, HELP).length, guild: requests(sent, ASK).length, sim: requests(sent, SIM).length };
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect({ help: requests(sent, HELP).length, guild: requests(sent, ASK).length, sim: requests(sent, SIM).length }).toEqual(before);
  });

  it("holds for the longer of two waits when a shorter one arrives after", async () => {
    let calls = 0;
    await openHelp({ [HELP]: () => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "30" } } : { status: 200, data: testHelpResponse() }), [SIM]: limited(3) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("30 seconds"))).toBeTruthy();
    await settle(4000);
    expect(screen.getByText(GUILD_HELP_PHONE_COPY.held("26 seconds"))).toBeTruthy();
  });

  it("keeps a retry asked for while the simulation waits, and sends it when the wait ends", async () => {
    let helpCalls = 0;
    let simCalls = 0;
    const sent = await openHelp({
      [HELP]: () => (++helpCalls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testHelpResponse() }),
      [SIM]: () => (++simCalls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "3" } } : { status: 200, data: testSimResponse() }),
    });
    expect(await screen.findByText(GUILD_HELP_PROBLEM)).toBeTruthy();
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("3 seconds"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retrying })).toBeDisabled();
    expect(requests(sent, HELP)).toHaveLength(1);
    await settle(3000);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(requests(sent, HELP)).toHaveLength(2);
    expect(screen.queryByText(GUILD_HELP_PROBLEM)).toBeNull();
  });

  it("holds the simulation too, without calling it a failure, and reads it again after the wait", async () => {
    let calls = 0;
    await openHelp({ [SIM]: () => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "2" } } : { status: 200, data: testSimResponse() }) });
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(2);
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("2 seconds"))).toBeTruthy();
    expect(screen.queryByText(GUILD_SIM_TEXT.problem)).toBeNull();
    await settle(2000);
    expect(await screen.findByText(GUILD_SIM_TEXT.tag)).toBeTruthy();
  });
});

describe("what is read aloud", () => {
  it("says nothing when the tab opens, then the count once a filter has settled", async () => {
    await openHelp();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await settle(1000);
    expect(announce.mock.calls.filter(([message]) => message.includes("help opportunit"))).toHaveLength(0);
    await fireEvent.press(screen.getByRole("radio", { name: "Match type Gear upgrades" }));
    await settle(1000);
    expect(announce.mock.calls.filter(([message]) => message.includes("help opportunit")).map(([message]) => message)).toEqual([GUILD_HELP_PHONE_COPY.resultsCount(0)]);
  });
});
