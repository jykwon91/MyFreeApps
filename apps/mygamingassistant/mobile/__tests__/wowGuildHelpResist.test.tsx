import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_HELP_PROBLEM, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadResistFights } from "@mygamingassistant/api-client/wow/lib/guild/sim/loadResistFights";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import React from "react";
import { AccessibilityInfo } from "react-native";
import { GUILD_SKELETON, GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { store } from "../src/lib/store";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";
import { testGuild } from "../test-support/wowGuildFixtures";
import { testHelpResponse, testResistSimResponse, testSimResponse } from "../test-support/wowGuildHelpFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real file by default; a test that needs the load to fail or wait says so.
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ ...jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData"), loadCraftingData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/guild/sim/loadResistFights", () => ({ ...jest.requireActual("@mygamingassistant/api-client/wow/lib/guild/sim/loadResistFights"), loadResistFights: jest.fn() }));

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const HELP_PAGE = `${PAGE}?tab=help`;
const RESIST_PAGE = `${HELP_PAGE}&help_view=resist`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const HELP = `GET /wow/guilds/${GUILD_SLUG}/help`;
const SIM = `GET /wow/guilds/${GUILD_SLUG}/sim`;
const HIDDEN = { includeHiddenElements: true };
const ok = (data: unknown) => () => ({ status: 200, data });
const limited = (seconds: number): FakeRoute => () => ({ status: 429, data: { detail: "no" }, headers: { "retry-after": String(seconds) } });
const settle = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const requests = (sent: ReturnType<typeof serve>, route: string) => sent.filter((request) => request.route === route);
const fightsFile = jest.mocked(loadResistFights);
const crafting = jest.mocked(loadCraftingData);
const realFights = () => jest.requireActual<{ loadResistFights: typeof loadResistFights }>("@mygamingassistant/api-client/wow/lib/guild/sim/loadResistFights").loadResistFights();
let announce: jest.SpyInstance;

async function openResist(routes: Record<string, FakeRoute> = {}, url = RESIST_PAGE) {
  const sent = serve({ [ASK]: ok(testGuild()), [HELP]: ok(testHelpResponse()), [SIM]: ok(testResistSimResponse()), ...routes });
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
  fightsFile.mockReset().mockImplementation(realFights);
  crafting.mockReset().mockImplementation(jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData);
});

describe("the two views", () => {
  it("opens on the upgrades without reading the fights, and opens the fights from the chip, kept in the route", async () => {
    await openResist({}, HELP_PAGE);
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.getByRole("radio", { name: "Show Upgrades" }).props.accessibilityState.checked).toBe(true);
    expect(fightsFile).not.toHaveBeenCalled();
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: `Show ${GUILD_RESIST_TEXT.heading}` }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.resistFight)).toBeTruthy();
    expect(fightsFile).toHaveBeenCalledTimes(1);
    expect(screen).toHaveSearchParams({ tab: "help", help_view: "resist", help_school: "fire" });
    expect(screen.getByRole("radio", { name: `Show ${GUILD_RESIST_TEXT.heading}` }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole("radio", { name: "Show Upgrades" }));
    expect(screen).toHaveSearchParams({ tab: "help" });
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
  });

  it("shows the fight, what it assumes and a card that says what it does for the school, in place of the upgrades' ranking line", async () => {
    await openResist();
    const fight = within(await screen.findByTestId(GUILD_TEST_IDS.resistFight));
    expect(fight.getByRole("header")).toHaveTextContent("Ragnaros, Molten Core");
    expect(fight.getByText(/^The fire resistance fight/)).toBeTruthy();
    expect(fight.getByText("• Wrath of Ragnaros: 1,000 damage")).toBeTruthy();
    expect(fight.getByText("• Elemental Fire: 2,160 to 2,640 damage (tank only)")).toBeTruthy();
    expect(fight.getByText(/^Which of these raids are open on Forever/)).toBeTruthy();
    expect(screen.getByText(GUILD_RESIST_PHONE_COPY.intro(60))).toBeTruthy();
    const [card] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(card).getByText("Fire resistance 0 → 10")).toBeTruthy();
    expect(within(card).getByLabelText("Fire resistance 0 to 10")).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: GUILD_HELP_PHONE_COPY.rankedSummary })).toBeNull();
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpNotes)).toBeNull();
  });

  it("keeps the where-the-numbers-come-from and the assumptions folded until they are opened", async () => {
    await openResist();
    await screen.findByTestId(GUILD_TEST_IDS.resistFight);
    expect(screen.queryByText(/^• Wrath of Ragnaros: Forever client spell/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_RESIST_TEXT.sources }));
    expect(screen.getByText(/^• Wrath of Ragnaros: Forever client spell 20566/)).toBeTruthy();
    expect(screen.queryByText(/^• Resistance takes off what Forever's partial-resist rule/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_RESIST_TEXT.assumptionsSummary }));
    expect(screen.getByText(/^• Resistance takes off what Forever's partial-resist rule/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_RESIST_TEXT.leftOutSummary }));
    expect(screen.getByText(/^• No raid fight that stacks it is settled/)).toBeTruthy();
    expect(screen.getByText(/^• No raid fight stacks it/)).toBeTruthy();
  });
});

describe("the schools", () => {
  it("switches the fight and its cards with a chip, and keeps the school in the route", async () => {
    await openResist();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.getByRole("radio", { name: "Resistance to Fire" }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole("radio", { name: "Resistance to Frost" }));
    expect(await screen.findByText("Sapphiron, Naxxramas")).toBeTruthy();
    expect(screen.getByText("Frost resistance 3 → 8")).toBeTruthy();
    expect(screen.queryByText("Ragnaros, Molten Core")).toBeNull();
    expect(screen).toHaveSearchParams({ tab: "help", help_view: "resist", help_school: "frost" });
  });

  it("changes school without ranking again: the filters never lag behind (no dimmed cards or sketch), and nothing is asked of the server", async () => {
    const sent = await openResist();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    // A render where the deferred filters differ from the current ones is what dims the cards and draws the sketch.
    const lagging: boolean[] = [];
    const real = React.useDeferredValue;
    const spy = jest.spyOn(React, "useDeferredValue").mockImplementation(<T,>(value: T): T => {
      const deferred = real(value);
      lagging.push(deferred !== value);
      return deferred;
    });
    await fireEvent.press(screen.getByRole("radio", { name: "Resistance to Frost" }));
    await screen.findByText("Sapphiron, Naxxramas");
    spy.mockRestore();
    expect(lagging.length).toBeGreaterThan(0);
    expect(lagging).not.toContain(true);
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(0);
    expect(requests(sent, SIM)).toHaveLength(1);
    expect(requests(sent, HELP)).toHaveLength(1);
  });

  it("keeps a card's open Details in its own view: the same member and slot is shut in the other", async () => {
    await openResist({}, HELP_PAGE);
    const [upgradesCard] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(within(upgradesCard).getAllByRole("button", { name: GUILD_HELP_PHONE_COPY.details })[0]);
    expect(within(upgradesCard).getAllByRole("button", { name: GUILD_HELP_PHONE_COPY.details })[0].props.accessibilityState.expanded).toBe(true);
    await fireEvent.press(screen.getByRole("radio", { name: `Show ${GUILD_RESIST_TEXT.heading}` }));
    const [resistCard] = await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(within(resistCard).getAllByRole("button", { name: GUILD_HELP_PHONE_COPY.details })[0].props.accessibilityState.expanded).toBe(false);
  });

  it("opens the school a link names, and says so plainly when a school has no results", async () => {
    await openResist({}, `${RESIST_PAGE}&help_school=nature`);
    expect(await screen.findByText("Princess Huhuran, Ahn'Qiraj Temple")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Resistance to Nature" }).props.accessibilityState.checked).toBe(true);
    expect(await screen.findByText(GUILD_RESIST_TEXT.noResults)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
  });

  it("falls back to Fire for a school with no fight, and says which it was given", async () => {
    await openResist({}, `${RESIST_PAGE}&help_school=shadow`);
    expect(await screen.findByText("Ragnaros, Molten Core")).toBeTruthy();
    expect(screen.getByTestId(GUILD_TEST_IDS.resistNote)).toHaveTextContent(GUILD_RESIST_PHONE_COPY.unknownSchool("shadow", "Fire"));
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
  });

  it("keeps a school in the link out of the upgrades", async () => {
    await openResist({}, `${HELP_PAGE}&help_school=frost`);
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistNote)).toBeNull();
    expect(fightsFile).not.toHaveBeenCalled();
  });
});

describe("the filters here", () => {
  it("are PvE only: a PvP link reads the PvE results, says so, offers neither score nor level, and keeps PvP for the upgrades", async () => {
    await openResist({}, `${RESIST_PAGE}&help_mode=pvp&help_l60=1`);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(screen.getByTestId(GUILD_TEST_IDS.resistNote)).toHaveTextContent(GUILD_RESIST_PHONE_COPY.pveOnly);
    expect(screen.getByRole("button", { name: /^Filters\./ })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Filters\./ }));
    expect(screen.queryByRole("radio", { name: "Score gear for PvP" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /^Level 60 only/ })).toBeNull();
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpSummary)).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Show Upgrades" }));
    expect(screen).toHaveSearchParams({ tab: "help", help_mode: "pvp", help_l60: "1" });
    expect(screen.getByRole("button", { name: /^Filters \(2\)\./ })).toBeTruthy();
  });

  it("clear only what is on screen, leaving the score mode the reader chose for the upgrades", async () => {
    await openResist({}, `${RESIST_PAGE}&help_mode=pvp&help_type=gear`);
    expect(await screen.findByText(GUILD_RESIST_TEXT.noneForFilter)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HELP_PHONE_COPY.clearFilters }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(screen).toHaveSearchParams({ tab: "help", help_view: "resist", help_mode: "pvp" });
  });

  it("say a member below the cap has no fights, not that the filters hide them", async () => {
    await openResist({}, `${RESIST_PAGE}&help_for=test-character-3`);
    expect(await screen.findByText(GUILD_RESIST_PHONE_COPY.notLevelCap("Test Character 3", 60))).toBeTruthy();
    expect(screen.queryByText(GUILD_RESIST_TEXT.noneForFilter)).toBeNull();
  });

  it("narrow the cards, and say so when a filter hides every one", async () => {
    await openResist();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(screen.getByRole("radio", { name: "Match type Gear upgrades" }));
    expect(await screen.findByText(GUILD_RESIST_TEXT.noneForFilter)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
  });
});

describe("loading and failing", () => {
  it("shows the intro and the school chips at once, and sketches the fight, as one busy region, while the file loads", async () => {
    fightsFile.mockReturnValue(new Promise(() => undefined));
    await openResist();
    expect(await screen.findByTestId(GUILD_TEST_IDS.resistFightSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Resistance to Fire" })).toBeTruthy();
    expect(screen.getByText(GUILD_RESIST_PHONE_COPY.intro(60))).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: GUILD_RESIST_PHONE_COPY.loadingFight })).toBeBusy();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
  });

  it("says the fight didn't load and reads it again where it is", async () => {
    fightsFile.mockRejectedValueOnce(new Error("offline"));
    await openResist();
    const problem = within(await screen.findByTestId(GUILD_TEST_IDS.resistProblem));
    expect(problem.getByText(GUILD_RESIST_PHONE_COPY.problem)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
    await fireEvent.press(problem.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.resistFight)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistProblem)).toBeNull();
    expect(fightsFile).toHaveBeenCalledTimes(2);
  });

  it("says the guild's gear didn't load, with the fight's controls left out, and reads it again from the panel", async () => {
    let calls = 0;
    await openResist({ [HELP]: () => (++calls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testHelpResponse() }) });
    expect(await screen.findByText(GUILD_HELP_PROBLEM)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFight)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(screen.queryByText(GUILD_HELP_PROBLEM)).toBeNull();
  });

  it("says the recipes didn't load and reads them again from the notice, then shows the cards", async () => {
    crafting.mockRejectedValueOnce(new Error("offline"));
    await openResist();
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.craftingProblem)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
  });

  it("sketches the view's own shape while the guild's gear loads", async () => {
    serve({ [ASK]: ok(testGuild()), [HELP]: () => new Promise<never>(() => undefined) });
    await renderApp(RESIST_PAGE);
    await screen.findByTestId(GUILD_TEST_IDS.banner);
    const sketch = within(screen.getByTestId(GUILD_TEST_IDS.helpSkeleton, HIDDEN));
    expect(sketch.getByTestId(GUILD_TEST_IDS.resistFightSkeleton, HIDDEN)).toBeTruthy();
    expect(sketch.getAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.helpCards);
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });

  it("keeps the upgrades' sketch free of the fight's", async () => {
    serve({ [ASK]: ok(testGuild()), [HELP]: () => new Promise<never>(() => undefined) });
    await renderApp(HELP_PAGE);
    await screen.findByTestId(GUILD_TEST_IDS.banner);
    expect(screen.queryByTestId(GUILD_TEST_IDS.resistFightSkeleton, HIDDEN)).toBeNull();
  });

  it("sketches only the cards while the simulation loads", async () => {
    serve({ [ASK]: ok(testGuild()), [HELP]: ok(testHelpResponse()), [SIM]: () => new Promise<never>(() => undefined) });
    await renderApp(RESIST_PAGE);
    expect(await screen.findByTestId(GUILD_TEST_IDS.resistFight)).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCardSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.helpCards);
  });

  it("says the simulation didn't load with its banner and Retry, never that nothing matched", async () => {
    let calls = 0;
    await openResist({ [SIM]: () => (++calls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: testResistSimResponse() }) });
    expect(await screen.findByText(GUILD_RESIST_PHONE_COPY.simProblem)).toBeTruthy();
    expect(screen.queryByText(GUILD_RESIST_TEXT.noResults)).toBeNull();
    expect(screen.queryByText(GUILD_RESIST_TEXT.noneForFilter)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_SIM_TEXT.retry }));
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(screen.queryByText(GUILD_RESIST_PHONE_COPY.simProblem)).toBeNull();
  });

  it("holds for a 429 on the simulation as a wait, never a failure, and shows the cards after it", async () => {
    let calls = 0;
    const sent = await openResist({ [SIM]: () => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "3" } } : { status: 200, data: testResistSimResponse() }) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("3 seconds"))).toBeTruthy();
    expect(screen.queryByText(GUILD_RESIST_PHONE_COPY.simProblem)).toBeNull();
    expect(screen.queryByText(GUILD_RESIST_TEXT.noResults)).toBeNull();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(0);
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect(requests(sent, SIM)).toHaveLength(1);
    expect(requests(sent, HELP)).toHaveLength(1);
    await settle(3000);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
    expect(requests(sent, SIM)).toHaveLength(2);
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpHeld)).toBeNull();
  });

  it("holds for a 429 on the guild's gear too, with the fight's own words still shown", async () => {
    await openResist({ [HELP]: limited(30) });
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.held("30 seconds"))).toBeTruthy();
    expect(screen.queryByText(GUILD_RESIST_TEXT.noResults)).toBeNull();
  });
});

describe("what is read aloud", () => {
  const counts = () => announce.mock.calls.map(([message]) => message).filter((message: string) => message.includes("resistance upgrade"));

  it("says nothing when the view opens from a link, then the school and its count once, for each school picked", async () => {
    await openResist();
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await settle(1000);
    expect(counts()).toEqual([]);
    await fireEvent.press(screen.getByRole("radio", { name: "Resistance to Frost" }));
    await settle(1000);
    expect(counts()).toEqual([GUILD_RESIST_PHONE_COPY.resultsCount("Frost", 1)]);
    await fireEvent.press(screen.getByRole("radio", { name: "Resistance to Nature" }));
    await settle(1000);
    expect(counts()).toEqual([GUILD_RESIST_PHONE_COPY.resultsCount("Frost", 1), GUILD_RESIST_PHONE_COPY.resultsCount("Nature", 0)]);
  });

  it("says no count while the simulation failed or is held back, whatever is picked", async () => {
    const sent = await openResist({ [SIM]: limited(30) });
    await screen.findByText(GUILD_HELP_PHONE_COPY.held("30 seconds"));
    await fireEvent.press(screen.getByRole("radio", { name: "Resistance to Frost" }));
    await settle(1000);
    expect(counts()).toEqual([]);
    expect(requests(sent, SIM)).toHaveLength(1);
  });

  it("says the resistance count, not the upgrades', when the view is picked", async () => {
    await openResist({ [SIM]: ok(testSimResponse()) }, HELP_PAGE);
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await fireEvent.press(screen.getByRole("radio", { name: `Show ${GUILD_RESIST_TEXT.heading}` }));
    await screen.findByTestId(GUILD_TEST_IDS.resistFight);
    await settle(1000);
    expect(announce.mock.calls.map(([message]) => message).filter((message: string) => message.includes("help opportunit"))).toEqual([]);
    expect(counts()).toEqual([GUILD_RESIST_PHONE_COPY.resultsCount("Fire", 0)]);
  });
});

describe("a refresh of the simulation that fails", () => {
  it("keeps the fight's cards from before, as the upgrades keep theirs, with the banner saying why", async () => {
    let calls = 0;
    await openResist({ [SIM]: () => (++calls === 1 ? { status: 200, data: testResistSimResponse() } : { status: 500, data: { detail: "no" } }) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.help).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(GUILD_HELP_PHONE_COPY.simRefreshProblem)).toBeTruthy();
    expect(screen.queryByText(GUILD_RESIST_PHONE_COPY.simProblem)).toBeNull();
    expect(screen.getAllByTestId(GUILD_TEST_IDS.helpCard)).toHaveLength(1);
  });
});

describe("the upgrades beside it", () => {
  it("leave the empty-slot footer to the upgrades", async () => {
    const response = testHelpResponse();
    response.members[0].equipped.push({ slot: "NECK", item_id: 1003, name: "Test Bead Necklace", item_level: 10, inventory_type: "NECK", enchantments: [], permanently_enchanted: false });
    await openResist({ [HELP]: ok(response) });
    await screen.findAllByTestId(GUILD_TEST_IDS.helpCard);
    expect(screen.queryByTestId(GUILD_TEST_IDS.helpEmptySlots)).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Show Upgrades" }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.helpEmptySlots)).toBeTruthy();
    expect(screen.getByText(GUILD_HELP_TEXT.noOtherOption, { exact: false })).toBeTruthy();
  });
});
