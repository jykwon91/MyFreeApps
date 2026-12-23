import { GUILD_NOT_FOUND_STATUS, GUILD_LOAD_PROBLEM, GUILD_SLUG, GUILD_STATE_MESSAGES, GUILD_PAGE_STATES, GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { FIRSTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { guildTitleLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildTitleLabel";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { GUILD_BANNER_COPY, GUILD_BANNER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { GUILD_NOTICE_COPY, GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_TITLE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import { awardGuildTitles } from "@mygamingassistant/api-client/wow/lib/guild/guildTitles";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactTestRendererJSON } from "react-test-renderer";
import { AccessibilityInfo, Keyboard, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { GUILD_HOME_TEST_IDS } from "../src/constants/wowGuildHome";
import { GUILD_COUNT_ANNOUNCE_DELAY_MS, GUILD_MESSAGES, GUILD_SKELETON, GUILD_TEST_IDS, GUILD_TITLE } from "../src/constants/wowGuild";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testGuild, testGuildMember } from "../test-support/wowGuildFixtures";
import { testCharacter } from "../test-support/wowCharacterFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const ROSTER = `${PAGE}?tab=roster`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const ok = (data: unknown) => () => ({ status: 200, data });
const fail = (status: number) => () => ({ status, data: { detail: "no" } });
const HIDDEN = { includeHiddenElements: true };
const never: FakeRoute = () => new Promise(() => undefined);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => message.startsWith("Showing "));
const announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const dismiss = jest.spyOn(Keyboard, "dismiss");

function api(guild = testGuild(), routes: Record<string, FakeRoute> = {}) {
  return serve({ [ASK]: ok(guild), ...routes });
}

/** The titles the native navigation headers carry, which show up only as a prop of the header's native view. */
function headerTitles(node: ReactTestRendererJSON | ReactTestRendererJSON[] | null = screen.toJSON()): string[] {
  if (node === null) return [];
  if (Array.isArray(node)) return node.flatMap((each) => headerTitles(each));
  const own = typeof node.props.title === "string" ? [node.props.title] : [];
  return [...own, ...(node.children ?? []).flatMap((child) => (typeof child === "string" ? [] : headerTitles(child)))];
}
const roster = () => screen.getByTestId(GUILD_TEST_IDS.roster);
const names = () => screen.getAllByTestId(GUILD_TEST_IDS.memberName).map((each) => within(each).getAllByText(/^Test Character/)[0].props.children);
const count = () => screen.getByTestId(GUILD_TEST_IDS.count).props.children;
const tab = (label: string) => screen.getByRole("tab", { name: label });

/** Picks a choice from a field that opens a sheet of them. */
async function pick(field: RegExp, choice: string | RegExp) {
  await fireEvent.press(screen.getByRole("button", { name: field }));
  await fireEvent.press(await screen.findByRole("radio", { name: choice }));
}

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  dismiss.mockClear();
});

describe("the guild screen", () => {
  it("opens on Home, as the website does, with the banner above the six tabs, in the website's order", async () => {
    api();
    await renderApp(PAGE);
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.roster)).toBeNull();
    const banner = screen.getByTestId(GUILD_TEST_IDS.banner);
    expect(within(banner).getByText("Alliance")).toBeTruthy();
    expect(within(banner).getByText(GUILD_BANNER_COPY.shown(6, 7))).toBeTruthy();
    expect(within(banner).getByRole("header", { name: "Test Guild" })).toBeTruthy();
    expect(within(banner).getByText("<Test Guild>")).toBeTruthy();
    expect(within(banner).getByText("5,000 honorable kills")).toBeTruthy();
    expect(within(banner).getByText("2 of 6 at level 60")).toBeTruthy();
    expect(within(banner).getByText(GUILD_BANNER_COPY.master)).toBeTruthy();
    expect(within(banner).getByText("Test Character 1")).toBeTruthy();
    expect(within(screen.getByTestId(GUILD_TEST_IDS.tabs)).getAllByRole("tab").map((each) => each.props.accessibilityState.selected)).toEqual([true, false, false, false, false, false]);
    expect(screen.getAllByRole("tab").map((each) => within(each).getByText(/./).props.children)).toEqual(["Home", "Firsts", "Titles", "Who can craft?", "Roster", "Help each other"]);
  });

  it("titles the screen with the guild's name, with no angle brackets for a screen reader to read out, and plainly while it loads", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(headerTitles()).toContain("Test Guild");
    expect(headerTitles()).not.toContain("<Test Guild>");
  });

  it("is titled Guild until the guild is known", async () => {
    api(testGuild(), { [ASK]: never });
    await renderApp(ROSTER);
    expect(await screen.findByTestId(GUILD_TEST_IDS.rosterSkeleton, HIDDEN)).toBeTruthy();
    expect(headerTitles()).toContain(GUILD_TITLE);
  });

  it.each([
    ["", GUILD_HOME_TEST_IDS.home],
    ["?tab=home", GUILD_HOME_TEST_IDS.home],
    ["?tab=week", GUILD_HOME_TEST_IDS.home],
    ["?tab=arena&me=test-character-2", GUILD_HOME_TEST_IDS.home],
    ["?me=test-character-2", GUILD_HOME_TEST_IDS.home],
    ["?tab=help", GUILD_TEST_IDS.help],
    // A tab nobody has opens Home, as on the website.
    ["?tab=nonsense", GUILD_HOME_TEST_IDS.home],
    ["?tab=crafting", GUILD_TEST_IDS.crafting],
    ["?recipe=linen", GUILD_TEST_IDS.crafting],
    ["?tab=firsts", GUILD_TEST_IDS.firsts],
    ["?tab=titles", GUILD_TEST_IDS.titles],
    ["?tab=roster", GUILD_TEST_IDS.roster],
    ["?class=Mage", GUILD_TEST_IDS.roster],
  ])("%s opens the tab with test id %s", async (query, shown) => {
    api();
    await renderApp(`${PAGE}${query}`);
    expect(await screen.findByTestId(shown)).toBeTruthy();
  });

  it("switches tabs by a tap, writing the tab into the route and keeping the rest of it", async () => {
    api();
    await renderApp(`${PAGE}?me=test-character-2`);
    await screen.findByTestId(GUILD_HOME_TEST_IDS.home);
    await fireEvent.press(tab("Titles"));
    expect(await screen.findByTestId(GUILD_TEST_IDS.titles)).toBeTruthy();
    expect(screen).toHaveSearchParams({ tab: "titles", me: "test-character-2" });
    await fireEvent.press(tab("Firsts"));
    expect(await screen.findByTestId(GUILD_TEST_IDS.firsts)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.roster)).toBeNull();
    await fireEvent.press(tab("Who can craft?"));
    expect(await screen.findByTestId(GUILD_TEST_IDS.crafting)).toBeTruthy();
    expect(screen).toHaveSearchParams({ tab: "crafting", me: "test-character-2" });
    await fireEvent.press(tab("Roster"));
    expect(await screen.findByTestId(GUILD_TEST_IDS.roster)).toBeTruthy();
    expect(screen).toHaveSearchParams({ tab: "roster", me: "test-character-2" });
    await fireEvent.press(tab("Home"));
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
    expect(screen).toHaveSearchParams({ me: "test-character-2" });
  });

  it("is not in the WoW menu: it is opened from a character's guild", async () => {
    api();
    await renderApp("/wow-forever");
    const registryTitle = COMPANION_GAMES[WOW_FOREVER_SLUG].features.find((feature) => feature.path === GUILD_PAGE_PATH)?.title ?? "";
    expect(registryTitle).not.toBe("");
    // The WoW menu is open (its own pages are listed) and the guild's registry title is not among them.
    expect(await screen.findByRole("button", { name: /^Ask, Ask where things are/ })).toBeTruthy();
    expect(screen.queryByText(registryTitle)).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${registryTitle}`) })).toBeNull();
  });
});

describe("loading and not loading", () => {
  it.each([["home", GUILD_HOME_TEST_IDS.skeleton], ["roster", GUILD_TEST_IDS.rosterSkeleton], ["firsts", GUILD_TEST_IDS.firstsSkeleton], ["titles", GUILD_TEST_IDS.titlesSkeleton], ["crafting", GUILD_TEST_IDS.craftingSkeleton], ["help", GUILD_TEST_IDS.helpSkeleton]])(
    "sketches the banner, the tabs and the %s tab while the guild loads, as one busy region",
    async (open, outline) => {
      api(testGuild(), { [ASK]: never });
      await renderApp(`${PAGE}?tab=${open}`);
      expect(await screen.findByTestId(outline, HIDDEN)).toBeTruthy();
      expect(screen.getByTestId(GUILD_TEST_IDS.bannerSkeleton, HIDDEN)).toBeTruthy();
      expect(screen.getByTestId(GUILD_TEST_IDS.tabsSkeleton, HIDDEN)).toBeTruthy();
      expect(screen.getByRole("progressbar", { name: GUILD_MESSAGES.loading })).toBeBusy();
      expect(screen.queryByTestId(GUILD_TEST_IDS.banner)).toBeNull();
    },
  );

  it("draws as many member cards as the roster outline says", async () => {
    api(testGuild(), { [ASK]: never });
    await renderApp(ROSTER);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.rosterRowSkeleton, HIDDEN)).toHaveLength(GUILD_SKELETON.rows);
  });

  it("says why the guild didn't load, and tries again in place", async () => {
    let calls = 0;
    api(testGuild(), { [ASK]: () => (++calls === 1 ? { status: 502, data: { detail: "no" } } : { status: 200, data: testGuild() }) });
    await renderApp(ROSTER);
    expect(await screen.findByText(GUILD_LOAD_PROBLEM)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.banner)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.roster)).toBeTruthy();
    expect(calls).toBe(2);
  });

  it("keeps the failure on screen, busy, while it tries again", async () => {
    let answer: () => void = () => {};
    let calls = 0;
    api(testGuild(), {
      [ASK]: () => (++calls === 1 ? { status: 502, data: { detail: "no" } } : new Promise((resolve) => (answer = () => resolve({ status: 200, data: testGuild() })))),
    });
    await renderApp(ROSTER);
    await fireEvent.press(await screen.findByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retrying })).toBeBusy();
    expect(screen.getByText(GUILD_LOAD_PROBLEM)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.rosterSkeleton)).toBeNull();
    await act(async () => answer());
    expect(await screen.findByTestId(GUILD_TEST_IDS.roster)).toBeTruthy();
  });

  it("says a guild it has never stored is not stored, with the way to look up a character", async () => {
    api(testGuild(), { [ASK]: fail(GUILD_NOT_FOUND_STATUS) });
    await renderApp(ROSTER);
    expect(await screen.findByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.notStored])).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: GUILD_NOTICE_COPY.lookUp }));
    expect(screen).toHavePathname("/wow-forever/character");
  });

  it("says Blizzard no longer has a guild that is gone, with no tabs", async () => {
    api(testGuild({ gone: true }));
    await renderApp(ROSTER);
    expect(await screen.findByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.gone])).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.tabs)).toBeNull();
  });

  it("says the roster is still being collected, and checks again on a tap", async () => {
    let calls = 0;
    api(testGuild(), { [ASK]: () => (++calls === 1 ? { status: 200, data: testGuild({ roster_updated_at: null, members: [] }) } : { status: 200, data: testGuild() }) });
    await renderApp(ROSTER);
    expect(await screen.findByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.collecting])).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.tabs)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.check }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.roster)).toBeTruthy();
    expect(screen.queryByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.collecting])).toBeNull();
  });

  it("notes that the last roster update failed, from the one before it", async () => {
    api(testGuild({ refresh_failed: true }));
    await renderApp(ROSTER);
    expect(await screen.findByTestId(GUILD_TEST_IDS.notice)).toBeTruthy();
    expect(screen.getByText(/^Blizzard didn't answer the last roster update, so this list is from /)).toBeTruthy();
  });

  it("says a check that failed with the roster still being collected on screen, and lets the next one through", async () => {
    let calls = 0;
    api(testGuild(), {
      [ASK]: () => {
        calls += 1;
        if (calls === 2) return { status: 502, data: { detail: "no" } };
        return { status: 200, data: calls === 1 ? testGuild({ roster_updated_at: null, members: [] }) : testGuild() };
      },
    });
    await renderApp(ROSTER);
    await screen.findByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.collecting]);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.check }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.loadProblem)).toHaveTextContent(GUILD_LOAD_PROBLEM);
    expect(announceNow).toHaveBeenCalledWith(GUILD_LOAD_PROBLEM);
    expect(screen.getByText(GUILD_STATE_MESSAGES[GUILD_PAGE_STATES.collecting])).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.check }));
    expect(await screen.findByTestId(GUILD_TEST_IDS.roster)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.loadProblem)).toBeNull();
  });

  it("says a pull to refresh that failed with the guild on screen, keeps what was loaded, and clears it when a pull works", async () => {
    let calls = 0;
    api(testGuild(), { [ASK]: () => (++calls === 2 ? { status: 502, data: { detail: "no" } } : { status: 200, data: testGuild() }) });
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await act(async () => roster().props.refreshControl.props.onRefresh());
    expect(await screen.findByTestId(GUILD_TEST_IDS.loadProblem)).toHaveTextContent(GUILD_LOAD_PROBLEM);
    expect(names()).toHaveLength(6);
    await act(async () => roster().props.refreshControl.props.onRefresh());
    await waitFor(() => expect(screen.queryByTestId(GUILD_TEST_IDS.loadProblem)).toBeNull());
  });

  it("refreshes on a pull", async () => {
    const sent = api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await act(async () => roster().props.refreshControl.props.onRefresh());
    expect(sent.filter((request) => request.route === ASK)).toHaveLength(2);
  });
});

describe("the banner's footer", () => {
  it("says when the roster was updated, and who isn't listed", async () => {
    api(testGuild({ unlisted_members: [{ name: "Test Alt", level: 12, rank: 4, reason: "no_profile" }, { name: null, level: null, rank: null, reason: "unreadable" }] }));
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(screen.getByText(/^Roster updated 1 hour ago/)).toBeTruthy();
    expect(screen.getByText(GUILD_BANNER_COPY.missing(1))).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.unlisted)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_BANNER_COPY.unlistedSummary }));
    const list = screen.getByTestId(GUILD_TEST_IDS.unlisted);
    expect(within(list).getByText("Test Alt")).toBeTruthy();
    expect(within(list).getByText(GUILD_BANNER_COPY.unlistedUnreadable)).toBeTruthy();
  });

  it("says the roster was last updated, and why, when it is old", async () => {
    api(testGuild({ roster_updated_at: new Date(Date.now() - 5 * 3_600_000).toISOString() }));
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(screen.getByText(/^Roster last updated 5 hours ago/)).toBeTruthy();
    expect(screen.getByText(GUILD_BANNER_COPY.stale)).toBeTruthy();
  });

  it("is red for the Horde", async () => {
    api(testGuild({ faction: "horde" }));
    await renderApp(ROSTER);
    const banner = await screen.findByTestId(GUILD_TEST_IDS.banner);
    expect(within(banner).getByText("Horde")).toBeTruthy();
    const top = banner.children[0];
    if (typeof top === "string") throw new Error("The banner's colour block is missing");
    expect(StyleSheet.flatten(top.props.style as StyleProp<ViewStyle>)?.backgroundColor).toBe(GUILD_BANNER_STYLES.horde.color);
  });
});

describe("the roster", () => {
  it("lists every member by rank, with level, class, item level and rank", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(names()).toEqual(["Test Character 1", "Test Character 2", "Test Character 3", "Test Character 4", "Test Character 5", "Test Character 6"]);
    expect(count()).toBe(GUILD_ROSTER_COPY.showing(6, 6));
    const first = screen.getAllByTestId(GUILD_TEST_IDS.member)[0];
    expect(within(first).getByText("Level 60 · Warrior · item level 60 · Guild master")).toBeTruthy();
    expect(screen.getByText("Level 20 · Priest · Rank 4")).toBeTruthy();
    expect(screen.getByText(GUILD_ROSTER_COPY.rankNote)).toBeTruthy();
  });

  it("opens a member's character on a tap", async () => {
    api(testGuild(), { "GET /wow/characters/test-character-3": ok(testCharacter({ slug: "test-character-3", name: "Test", surname: "Character 3" })) });
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    const member = screen.getAllByTestId(GUILD_TEST_IDS.member)[2];
    await fireEvent.press(within(member).getByRole("link", { name: "Test Character 3" }));
    expect(screen).toHavePathname("/wow-forever/character/test-character-3");
  });

  it("lists each member's professions with skill and rank, the one filtered first", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    const second = screen.getAllByTestId(GUILD_TEST_IDS.member)[1];
    expect(within(within(second).getByTestId(GUILD_TEST_IDS.memberProfessions)).getAllByText(/\d/).map((each) => each.props.children.join?.("") ?? each.props.children)).toEqual(
      expect.arrayContaining([expect.stringContaining("Tailoring")]),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Profession Enchanting 1" }));
    const lines = screen.getAllByTestId(GUILD_TEST_IDS.memberProfessions);
    expect(lines).toHaveLength(1);
    expect(count()).toBe(GUILD_ROSTER_COPY.showing(1, 6));
  });

  it("filters by profession, and back to All by tapping the picked one again", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await fireEvent.press(screen.getByRole("radio", { name: "Profession Tailoring 2" }));
    expect(names()).toEqual(["Test Character 2", "Test Character 1"]);
    expect(screen).toHaveSearchParams({ tab: "roster", prof: "tailoring", sort: "skill" });
    await fireEvent.press(screen.getByRole("radio", { name: "Profession Tailoring 2" }));
    expect(count()).toBe(GUILD_ROSTER_COPY.showing(6, 6));
    expect(screen.getByRole("radio", { name: "Profession All 6" }).props.accessibilityState.checked).toBe(true);
  });

  it("finds a member by name, as typed, without writing the words into the route", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await fireEvent.changeText(screen.getByLabelText(GUILD_MESSAGES.searchLabel), "character 4");
    expect(names()).toEqual(["Test Character 4"]);
    expect(count()).toBe(GUILD_ROSTER_COPY.showing(1, 6));
    expect(screen).toHaveSearchParams({ tab: "roster" });
  });

  it("opens a retired ?tab=week link on Home and drops the param from the route in place, keeping ?me=", async () => {
    api();
    await renderApp(`${PAGE}?tab=week&me=test-character-2`);
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
    await waitFor(() => expect(screen).toHaveSearchParams({ me: "test-character-2" }));
  });

  it("starts the search from a link's ?q=, and clears it with the search field's button", async () => {
    api();
    await renderApp(`${PAGE}?q=character%205`);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(names()).toEqual(["Test Character 5"]);
    expect(screen.getByLabelText(GUILD_MESSAGES.searchLabel).props.value).toBe("character 5");
    await waitFor(() => expect(screen).toHaveSearchParams({ q: "character 5", tab: "roster" }));
    await fireEvent.press(screen.getByRole("button", { name: /clear/i }));
    expect(names()).toHaveLength(6);
    expect(screen).toHaveSearchParams({ tab: "roster" });
  });

  it("filters by class, with each class's count, and by minimum level", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await pick(/^Class,/, "Mage (2)");
    expect(names()).toEqual(["Test Character 2", "Test Character 5"]);
    expect(screen).toHaveSearchParams({ tab: "roster", class: "Mage" });
    await pick(/^Level,/, "60+");
    expect(names()).toEqual(["Test Character 2"]);
    expect(screen).toHaveSearchParams({ tab: "roster", class: "Mage", level: "60" });
    await pick(/^Class,/, GUILD_ROSTER_COPY.anyClass);
    await pick(/^Level,/, GUILD_ROSTER_COPY.anyLevel);
    expect(names()).toHaveLength(6);
  });

  it("sorts by a column and reverses it, with the direction said", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await pick(/^Sort by,/, "Level");
    // Highest level first: three at 60 by rank, then 52, 45... (ties by rank).
    expect(names()).toEqual(["Test Character 1", "Test Character 2", "Test Character 5", "Test Character 3", "Test Character 6", "Test Character 4"]);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_ROSTER_COPY.reverseLabel(true) }));
    expect(screen.getByRole("button", { name: GUILD_ROSTER_COPY.reverseLabel(false) })).toBeTruthy();
    // The two at 60 keep their rank order: only the column reverses.
    expect(names().slice(-2)).toEqual(["Test Character 1", "Test Character 2"]);
    expect(names()[0]).toBe("Test Character 4");
  });

  it("offers the profession's skill as a sort only while a profession is picked", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await fireEvent.press(screen.getByRole("button", { name: /^Sort by,/ }));
    // The sheet is open: the other sorts are there to pick, the profession's skill is not.
    expect(await screen.findByRole("radio", { name: "Level" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /skill/i })).toBeNull();
  });

  it("says no members match, and clears the search and filters from there", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await fireEvent.changeText(screen.getByLabelText(GUILD_MESSAGES.searchLabel), "nobody");
    await pick(/^Class,/, "Mage (2)");
    expect(await screen.findByText(GUILD_ROSTER_COPY.noMatch)).toBeTruthy();
    expect(screen.queryByText(GUILD_ROSTER_COPY.rankNote)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(names()).toHaveLength(6);
    expect(screen.getByLabelText(GUILD_MESSAGES.searchLabel).props.value).toBe("");
  });

  it("reads the count out once the changes stop, for what the reader changed and never when it opens", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await act(async () => jest.advanceTimersByTimeAsync(GUILD_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(said()).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText(GUILD_MESSAGES.searchLabel), "character 4");
    await act(async () => jest.advanceTimersByTimeAsync(GUILD_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(said()).toEqual([GUILD_ROSTER_COPY.showing(1, 6)]);
  });

  it("shows a member's Blizzard data age and, for one the roster outran, when they were updated", async () => {
    const old = testGuildMember(7, { refreshed_at: "2026-11-01T00:00:00Z", blizzard_updated_at: "2026-12-01T10:00:00Z" });
    api(testGuild({ members: [...testGuild().members, old] }));
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(screen.getAllByText(/^Blizzard data from .* · updates when they log out$/).length).toBe(2);
    expect(screen.getAllByText(/^updated /).length).toBe(1);
  });

  it("shows a member's rarest titles by their name, +N for the rest, and folds them again", async () => {
    const guild = testGuild();
    api(guild);
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    const mine = awardGuildTitles(guild.members, guild.milestones).bySlug.get("test-character-1") ?? [];
    expect(mine).toHaveLength(5);
    const member = screen.getAllByTestId(GUILD_TEST_IDS.member)[0];
    const badge = (title: GuildTitle) => within(member).queryByLabelText(guildTitleLabel(title));
    expect(mine.slice(0, 3).map((each) => badge(each) !== null)).toEqual([true, true, true]);
    expect(mine.slice(3).map((each) => badge(each))).toEqual([null, null]);
    const more = within(member).getByRole("button", { name: GUILD_TITLE_COPY.showMore(2) });
    expect(more.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(more);
    expect(mine.map((each) => badge(each) !== null)).toEqual([true, true, true, true, true]);
    await fireEvent.press(within(member).getByRole("button", { name: GUILD_TITLE_COPY.showFewer }));
    expect(badge(mine[4])).toBeNull();
  });

  it("says a title is this week's, or a first, and is read out with what it is for", async () => {
    const guild = testGuild();
    api(guild);
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    const titles = awardGuildTitles(guild.members, guild.milestones).bySlug.get("test-character-2") ?? [];
    const delver = within(screen.getAllByTestId(GUILD_TEST_IDS.member)[1]).getByLabelText(guildTitleLabel(titles[0]));
    // The visible "First" tag is in the name, as the website reads it.
    expect(delver.props.accessibilityLabel).toBe(`Guild title: First ${titles[0].title} (${titles[0].earnedFor})`);
    expect(within(delver).getByText(GUILD_TITLE_COPY.first)).toBeTruthy();
  });

  it("opens the guild master's character from the banner", async () => {
    api();
    await renderApp(ROSTER);
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    await fireEvent.press(within(screen.getByTestId(GUILD_TEST_IDS.banner)).getByRole("link", { name: "Test Character 1" }));
    expect(screen).toHavePathname("/wow-forever/character/test-character-1");
  });
});

describe("the Firsts tab", () => {
  it("shows each first with its holder, the flavour and when it was first seen, and the race that is finished", async () => {
    api();
    await renderApp(`${PAGE}?tab=firsts`);
    expect(await screen.findByTestId(GUILD_TEST_IDS.firsts)).toBeTruthy();
    const cards = screen.getAllByTestId(GUILD_TEST_IDS.first);
    expect(cards.length).toBeGreaterThanOrEqual(2);
    expect(within(cards[0]).getByText("Dungeon Delver")).toBeTruthy();
    expect(within(cards[0]).getByText("first to clear every dungeon")).toBeTruthy();
    expect(within(cards[0]).getByText("Test Character 2")).toBeTruthy();
    expect(within(cards[0]).getByText(/^First seen /)).toBeTruthy();
    expect(screen.getByText(FIRSTS_COPY.note)).toBeTruthy();
    expect(screen.queryByText(FIRSTS_COPY.unclaimedHeading)).toBeNull();
  });

  it("lists the goals nobody has reached as up for grabs", async () => {
    api(testGuild({ milestones: [] }));
    await renderApp(`${PAGE}?tab=firsts`);
    await screen.findByTestId(GUILD_TEST_IDS.firsts);
    expect(screen.getByText(FIRSTS_COPY.unclaimedHeading)).toBeTruthy();
    expect(screen.getByText("Every dungeon cleared")).toBeTruthy();
  });

  it("marks a first from the last week New", async () => {
    const today = new Date().toISOString().slice(0, 10);
    api(testGuild({ milestones: [{ key: "all-dungeons", slug: "test-character-2", first_seen_day: today }] }));
    await renderApp(`${PAGE}?tab=firsts`);
    await screen.findByTestId(GUILD_TEST_IDS.firsts);
    expect(screen.getByText(FIRSTS_COPY.newBadge)).toBeTruthy();
  });

  it("opens a holder's character", async () => {
    api();
    await renderApp(`${PAGE}?tab=firsts`);
    await screen.findByTestId(GUILD_TEST_IDS.firsts);
    await fireEvent.press(within(screen.getAllByTestId(GUILD_TEST_IDS.first)[0]).getByRole("link", { name: "Test Character 2" }));
    expect(screen).toHavePathname("/wow-forever/character/test-character-2");
  });
});

describe("the Titles tab", () => {
  it("shows every title with its tier, flavour, what it is for, and who holds it", async () => {
    const guild = testGuild();
    api(guild);
    await renderApp(`${PAGE}?tab=titles`);
    expect(await screen.findByTestId(GUILD_TEST_IDS.titles)).toBeTruthy();
    const { awarded } = awardGuildTitles(guild.members, guild.milestones);
    expect(awarded.length).toBeGreaterThan(0);
    const cards = screen.getAllByTestId(GUILD_TEST_IDS.title);
    expect(cards).toHaveLength(awarded.length);
    expect(within(cards[0]).getByText(awarded[0].title)).toBeTruthy();
    expect(within(cards[0]).getByText(awarded[0].flavor)).toBeTruthy();
    expect(screen.getByText(GUILD_TITLE_COPY.note)).toBeTruthy();
  });

  it("says titles show up later when there are none", async () => {
    api(testGuild({ members: [testGuild().members[0]], milestones: [] }));
    await renderApp(`${PAGE}?tab=titles`);
    expect(await screen.findByText(GUILD_TITLE_COPY.empty)).toBeTruthy();
    expect(screen.queryByText(GUILD_TITLE_COPY.note)).toBeNull();
  });
});

describe("the route", () => {
  it("is opened by a link from a character's guild", async () => {
    api(testGuild(), { "GET /wow/characters/test-character": ok(testCharacter()) });
    await renderApp("/wow-forever/character/test-character");
    await act(async () => router.push(`${PAGE}?me=test-character`));
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
  });
});
