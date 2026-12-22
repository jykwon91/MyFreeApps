import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { CHAMPION_RIBBON, HEROES_COPY, HOT_RACES_COPY, QUESTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_SHOUTOUT } from "@mygamingassistant/api-client/wow/data/guild/guildShoutout";
import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { boardGroups } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { GuildReputations } from "@mygamingassistant/api-client/wow/types/guild/guildReputations";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import ReactNative, { AccessibilityInfo } from "react-native";
import { GUILD_MESSAGES, GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { GUILD_BOARD_STEP, GUILD_HOME_MESSAGES, GUILD_HOME_SKELETON, GUILD_HOME_TEST_IDS } from "../src/constants/wowGuildHome";
import { store } from "../src/lib/store";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { scrollSidewaysTo } from "../src/utils/scrollSidewaysTo";
import { renderApp } from "../test-support/renderApp";
import { testGuild, testGuildCrowd, testGuildMembers } from "../test-support/wowGuildFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));
jest.mock("../src/utils/scrollSidewaysTo", () => ({ scrollSidewaysTo: jest.fn() }));
// The shout-out names a real member of the real guild: the tests name a throwaway one.
jest.mock("@mygamingassistant/api-client/wow/data/guild/guildShoutout", () => ({ GUILD_SHOUTOUT: { slug: "test-character-3", badge: "Test badge" } }));

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const REPUTATIONS = `GET /wow/guilds/${GUILD_SLUG}/reputations`;
const ok = (data: unknown) => () => ({ status: 200, data });
const fail = () => ({ status: 502, data: { detail: "no" } });
const HIDDEN = { includeHiddenElements: true };
const never: FakeRoute = () => new Promise(() => undefined);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
// The test renderer has no native views to hand out a handle for.
const HANDLE = 7;
/** What the screen reader was told about a board (the screen's other parts say their own things). */
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => message.includes(" shown"));

const REPUTATION_ANSWER: GuildReputations = {
  faction_id: 1,
  factions: [
    { id: 1, name: "Test Faction One", members: 3 },
    { id: 2, name: "Test Faction Two", members: 2 },
  ],
  standings: [
    { slug: "test-character-1", tier: 6, value: 100, max: 21000 },
    { slug: "test-character-2", tier: 5, value: 50, max: 12000 },
    { slug: "test-character-3", tier: 5, value: 10, max: 12000 },
  ],
};
const SECOND_FACTION: GuildReputations = {
  faction_id: 2,
  factions: REPUTATION_ANSWER.factions,
  standings: [{ slug: "test-character-4", tier: 4, value: 7, max: 6000 }],
};

function api(guild = testGuild(), routes: Record<string, FakeRoute> = {}) {
  return serve({ [ASK]: ok(guild), ...routes });
}

const home = () => screen.getByTestId(GUILD_HOME_TEST_IDS.home);
const rows = () => screen.getAllByTestId(GUILD_HOME_TEST_IDS.row);
/** Each row's name, medal label and number, as they read. */
const rowNames = () => rows().map((row) => within(row).getByText(/^Test Character \d+$/).props.children);
const medals = () => rows().map((row) => within(row).getByLabelText(/ place/).props.accessibilityLabel);
const tile = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label.replace(/[()]/g, "\\$&")}, `) });

async function openHome(query = "", guild = testGuild(), routes: Record<string, FakeRoute> = {}) {
  const sent = api(guild, routes);
  await renderApp(`${PAGE}${query}`);
  await screen.findByTestId(GUILD_HOME_TEST_IDS.home);
  return sent;
}

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  focus.mockClear();
  jest.mocked(scrollIntoView).mockClear();
  jest.mocked(scrollSidewaysTo).mockClear();
  jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(HANDLE);
});

afterEach(() => jest.mocked(ReactNative.findNodeHandle).mockRestore());

describe("Home's shout-out", () => {
  it("shows the member's card with the badge, their name and 'Level N Class'", async () => {
    await openHome();
    const card = screen.getByTestId(GUILD_HOME_TEST_IDS.shoutout);
    expect(within(card).getByText(GUILD_SHOUTOUT.badge)).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Test Character 3" })).toBeTruthy();
    expect(within(card).getByText("Level 45 Rogue")).toBeTruthy();
  });

  it("is not shown when that member is not on the roster", async () => {
    const guild = testGuild();
    await openHome("", { ...guild, members: guild.members.filter((member) => member.slug !== GUILD_SHOUTOUT.slug) });
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.shoutout)).toBeNull();
  });
});

describe("the Arena's tiles", () => {
  it("groups every board, each tile naming its leader and the value, or that nobody leads it yet", async () => {
    await openHome();
    const arena = screen.getByTestId(GUILD_HOME_TEST_IDS.arena);
    expect(within(arena).getByText(LEADERBOARD_COPY.tiles.hint)).toBeTruthy();
    expect(boardGroups().map(([name]) => name)).toEqual(["Character", "PvP", "Dungeons", "Reputation", "This week"]);
    for (const [name] of boardGroups()) expect(within(arena).getByRole("header", { name })).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.tile).map((each) => each.props.accessibilityLabel)).toEqual([
      "Item level (level 60), Test Character 1, +1 tied, 60",
      "Fewest deaths (level 60), Test Character 1, 1",
      "Honorable kills, Test Character 1, 2,000",
      "Killing blows, Test Character 1, 49",
      "Deaths to players, Test Character 6, 6",
      "Total kills, Test Character 1, 4,900",
      "Dungeons completed, Test Character 1, 4",
      "Most farmed boss, Nobody yet",
      "Exalted reputations, Nobody yet",
      "One faction's standing, Pick a faction",
      "Levels gained, Nobody yet",
      "New dungeon clears, Nobody yet",
      "Honorable kills gained, Test Character 1, +1,200",
      "Killing blows gained, Nobody yet",
      "Total kills gained, Nobody yet",
    ]);
  });

  it("opens on the first board that ranks anyone, marked picked, with the status line and its rows", async () => {
    await openHome();
    expect(tile("Item level (level 60)").props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole("header", { name: "Item level (level 60)" })).toBeTruthy();
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.status)).toHaveTextContent("Item level (level 60): 2 of 2 shown · level 60 characters only");
    expect(rowNames()).toEqual(["Test Character 1", "Test Character 2"]);
    expect(medals()).toEqual(["1st place (tied)", "1st place (tied)"]);
    expect(screen.getAllByText(CHAMPION_RIBBON)).toHaveLength(2);
    // Opening the tab says nothing aloud.
    expect(said()).toEqual([]);
  });

  it("picks a board by a tap: it goes in the route, its rows and heading show, the reader is told, and the screen reader's cursor goes to the heading", async () => {
    await openHome();
    await fireEvent.press(tile("Honorable kills"));
    expect(screen).toHaveSearchParams({ board: "honorable-kills" });
    expect(tile("Honorable kills").props.accessibilityState.selected).toBe(true);
    expect(tile("Item level (level 60)").props.accessibilityState.selected).toBe(false);
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.resultsHeading)).toHaveTextContent("Honorable kills");
    expect(rowNames()).toEqual(["Test Character 1", "Test Character 2", "Test Character 3", "Test Character 4", "Test Character 5", "Test Character 6"]);
    expect(medals()).toEqual(["1st place", "2nd place", "3rd place", "4th place", "5th place", "6th place"]);
    expect(screen.getAllByText(CHAMPION_RIBBON)).toHaveLength(1);
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.status)).toHaveTextContent("Honorable kills: 6 of 6 shown");
    expect(said()).toEqual(["Honorable kills: 6 of 6 shown"]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(focus.mock.calls).toEqual([[HANDLE]]);
    // Another board's status is read as well; picking the board already shown changes nothing, so says nothing.
    await fireEvent.press(tile("Killing blows"));
    expect(said()).toEqual(["Honorable kills: 6 of 6 shown", "Killing blows: 6 of 6 shown"]);
    await fireEvent.press(tile("Killing blows"));
    expect(said()).toEqual(["Honorable kills: 6 of 6 shown", "Killing blows: 6 of 6 shown"]);
  });

  it("opens on the board a link names, and on the default for one that doesn't exist", async () => {
    await openHome("?board=killing-blows");
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.resultsHeading)).toHaveTextContent("Killing blows");
    expect(tile("Killing blows").props.accessibilityState.selected).toBe(true);
    await act(async () => router.setParams({ board: "no-such-board" }));
    expect(await screen.findByRole("header", { name: "Item level (level 60)" })).toBeTruthy();
  });

  it("has a Change board button that scrolls back up to the tiles, not to the results, and moves nothing else", async () => {
    await openHome("?board=killing-blows");
    await fireEvent.press(tile("Honorable kills"));
    const toResults = jest.mocked(scrollIntoView).mock.calls[0][2];
    await fireEvent.press(screen.getByRole("button", { name: GUILD_HOME_MESSAGES.changeBoard }));
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(jest.mocked(scrollIntoView).mock.calls[1][2]).not.toBe(toResults);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("shows a gains board with what the gain counts from, and since when each member's counts", async () => {
    await openHome("?board=honorable-kills-gained");
    expect(screen.getByText("Counted from each member's lookup at least 7 days ago, or from their earliest lookup when we've known them for less.")).toBeTruthy();
    expect(within(rows()[0]).getByText("Warrior · since Nov 5")).toBeTruthy();
    expect(within(rows()[0]).getByText("+1,200")).toBeTruthy();
    expect(medals()).toEqual(["1st place", "2nd place (tied)", "2nd place (tied)", "2nd place (tied)", "2nd place (tied)", "2nd place (tied)"]);
  });

  it("opens each row of tiles scrolled to the picked one, once, so the picked tile is in view", async () => {
    await openHome("?board=honorable-kills-gained");
    const [character, , , , thisWeek] = screen.getAllByTestId(GUILD_HOME_TEST_IDS.tileRow);
    // The picked tile is the third of "This week"; the rows are 72% of the screen's width inside its padding (750 wide in the test renderer, 16 pt padding twice on both sides, 1 pt borders), a gap of 8 pt between them.
    const tileWidth = (750 - 4 * 16 - 2) * 0.72;
    await fireEvent(character, "contentSizeChange", 1000, 100);
    expect(scrollSidewaysTo).not.toHaveBeenCalled();
    await fireEvent(thisWeek, "contentSizeChange", 1000, 100);
    await fireEvent(thisWeek, "contentSizeChange", 1100, 100);
    expect(scrollSidewaysTo).toHaveBeenCalledTimes(1);
    expect(jest.mocked(scrollSidewaysTo).mock.calls[0][1]).toBeCloseTo(2 * (tileWidth + 8));
  });

  it("explains who is missing from a board: no gain, no earlier lookup, or no number", async () => {
    const members = testGuild().members.map((member) => {
      if (member.slug === "test-character-1") return { ...member, baseline: null };
      if (member.slug === "test-character-2") return { ...member, baseline: { ...member.baseline!, honorable_kills: 800 } };
      if (member.slug === "test-character-3") return { ...member, baseline: { ...member.baseline!, honorable_kills: null } };
      return member;
    });
    await openHome("?board=honorable-kills-gained", testGuild({ members }));
    expect(screen.getByText("1 member had no gain, so they're not ranked.")).toBeTruthy();
    expect(screen.getByText("1 member needs a second lookup on another day to show a gain.")).toBeTruthy();
    expect(screen.getByText("1 member has no number for this yet, so they're not ranked.")).toBeTruthy();
    expect(rowNames()).toEqual(["Test Character 4", "Test Character 5", "Test Character 6"]);
  });

  it("says a board nobody has a number for is empty", async () => {
    await openHome("?board=exalted");
    expect(screen.getByText(LEADERBOARD_COPY.other.empty("Exalted reputations"))).toBeTruthy();
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.list)).toBeNull();
  });
});

describe("the viewer's place on a board", () => {
  it("marks the character ?me= names with You on every board, and says it isn't ranked where it isn't", async () => {
    await openHome("?me=test-character-2&board=honorable-kills");
    expect(within(rows()[1]).getByText(LEADERBOARD_COPY.list.you)).toBeTruthy();
    expect(screen.getAllByText(LEADERBOARD_COPY.list.you)).toHaveLength(1);
    await fireEvent.press(tile("Item level (level 60)"));
    expect(within(rows()[1]).getByText(LEADERBOARD_COPY.list.you)).toBeTruthy();
    await fireEvent.press(tile("Deaths to players"));
    expect(screen.getAllByText(LEADERBOARD_COPY.list.you)).toHaveLength(1);
  });

  it("explains a character on the roster that a board doesn't rank", async () => {
    await openHome("?me=test-character-4&board=item-level");
    expect(screen.getByText(LEADERBOARD_COPY.other.viewerUnranked)).toBeTruthy();
    expect(screen.queryByText(LEADERBOARD_COPY.list.you)).toBeNull();
  });

  it("pins a character below the top ten as Your rank, and folds it into the list once all rows show", async () => {
    await openHome("?me=test-character-30&board=honorable-kills", testGuild({ members: testGuildCrowd(30) }));
    expect(rows()).toHaveLength(10);
    const pinned = screen.getByTestId(GUILD_HOME_TEST_IDS.pinned);
    expect(within(pinned).getAllByTestId(GUILD_HOME_TEST_IDS.pinnedRow)).toHaveLength(1);
    expect(within(pinned).getByText(LEADERBOARD_COPY.list.yourRank)).toBeTruthy();
    expect(within(pinned).getByText("Test Character 30")).toBeTruthy();
    expect(within(pinned).getByText(LEADERBOARD_COPY.list.you)).toBeTruthy();
    expect(within(pinned).getByLabelText("30th place")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_MESSAGES.more(20) }));
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.pinned)).toBeNull();
    expect(within(rows()[29]).getByText(LEADERBOARD_COPY.list.you)).toBeTruthy();
  });

  it("ignores a ?me= that is not on the roster", async () => {
    await openHome("?me=nobody-here&board=honorable-kills");
    expect(screen.queryByText(LEADERBOARD_COPY.list.you)).toBeNull();
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.pinned)).toBeNull();
  });
});

describe("more rows on a board", () => {
  it("shows the top ten, then a step of rows at a time, and folds back to the top ten", async () => {
    const crowd = testGuildCrowd(40);
    await openHome("?board=honorable-kills", testGuild({ members: crowd }));
    expect(rows()).toHaveLength(10);
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.status)).toHaveTextContent("Honorable kills: 10 of 40 shown");
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.less)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: GUILD_MESSAGES.more(GUILD_BOARD_STEP) }));
    expect(rows()).toHaveLength(10 + GUILD_BOARD_STEP);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_MESSAGES.more(5) }));
    expect(rows()).toHaveLength(40);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: LEADERBOARD_COPY.list.showTop }));
    // Folding takes rows from above the button, so the page is scrolled back to the list.
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(rows()).toHaveLength(10);
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.less)).toBeNull();
  });
});

describe("This week's heroes", () => {
  it("shows the leader of each gains board with the gain and who is chasing", async () => {
    await openHome();
    const heroes = screen.getByTestId(GUILD_HOME_TEST_IDS.heroes);
    expect(within(heroes).getByRole("header", { name: HEROES_COPY.heading })).toBeTruthy();
    expect(within(heroes).getByText(HEROES_COPY.window(7))).toBeTruthy();
    const cards = within(heroes).getAllByTestId(GUILD_HOME_TEST_IDS.hero);
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText("Honorable kills gained")).toBeTruthy();
    expect(within(cards[0]).getByRole("link", { name: "Test Character 1" })).toBeTruthy();
    expect(within(cards[0]).getByText("+1,200")).toBeTruthy();
    expect(within(cards[0]).getByText("Test Character 2 is 1,100 HKs behind — defend the crown!")).toBeTruthy();
  });

  it("says no hero yet when nobody has a gain", async () => {
    const guild = testGuild();
    await openHome("", { ...guild, members: guild.members.map((member) => ({ ...member, baseline: null })) });
    expect(within(screen.getByTestId(GUILD_HOME_TEST_IDS.heroes)).getByText(HEROES_COPY.empty)).toBeTruthy();
  });
});

describe("Your quests", () => {
  it("lists the titles the viewer is closest to taking, three at most, each with its medallion", async () => {
    await openHome("?me=test-character-2");
    const quests = screen.getByTestId(GUILD_HOME_TEST_IDS.quests);
    expect(within(quests).getByRole("header", { name: QUESTS_COPY.heading })).toBeTruthy();
    expect(within(quests).getByText(QUESTS_COPY.note)).toBeTruthy();
    expect(within(quests).getAllByTestId(GUILD_HOME_TEST_IDS.quest).map((quest) => within(quest).getByText(/ to take /).props.children)).toEqual([
      "2 more killing blows to take Deathblow from Test Character 1",
      "101 more kills to take Reaper from Test Character 1",
      "2 more dungeon runs to take Crypt Crawler from Test Character 1",
    ]);
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.questsNudge)).toBeNull();
  });

  it("says no title is within reach for a viewer who leads everything", async () => {
    await openHome("?me=test-character-1", testGuild({ members: testGuild().members.slice(0, 1) }));
    expect(within(screen.getByTestId(GUILD_HOME_TEST_IDS.quests)).getByText(QUESTS_COPY.empty)).toBeTruthy();
  });

  it("nudges to look up a character with no ?me=, linking to the character screen", async () => {
    await openHome();
    const nudge = screen.getByTestId(GUILD_HOME_TEST_IDS.questsNudge);
    expect(within(nudge).getByText(QUESTS_COPY.nudge)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.quests)).toBeNull();
    await fireEvent.press(within(nudge).getByRole("link", { name: QUESTS_COPY.nudgeLink }));
    expect(screen).toHavePathname("/wow-forever/character");
  });

  it("says the character isn't in this guild for a ?me= that isn't on the roster, with the same way to look one up", async () => {
    await openHome("?me=nobody-here");
    const nudge = screen.getByTestId(GUILD_HOME_TEST_IDS.questsNudge);
    expect(within(nudge).getByText(QUESTS_COPY.unknown)).toBeTruthy();
    expect(within(nudge).getByRole("link", { name: QUESTS_COPY.nudgeLink })).toBeTruthy();
  });
});

describe("Hot races", () => {
  it("shows each close race as a duel with the title at stake and how far apart they are, the closest first", async () => {
    await openHome();
    const races = screen.getAllByTestId(GUILD_HOME_TEST_IDS.race);
    expect(races.map((race) => within(race).getAllByText(/./, HIDDEN).map((text) => text.props.children).join("|"))).toEqual([
      ["Killing blows · Deathblow", "Test Character 1", "49", HOT_RACES_COPY.versus, "Test Character 2", "48", "1 killing blow apart"].join("|"),
      ["Total kills · Reaper", "Test Character 1", "4,900", HOT_RACES_COPY.versus, "Test Character 2", "4,800", "100 kills apart"].join("|"),
      ["Deaths to players · Gank Magnet", "Test Character 6", "6", HOT_RACES_COPY.versus, "Test Character 5", "5", "1 death apart"].join("|"),
    ]);
  });

  it("is left out when no board has a close race", async () => {
    const guild = testGuild();
    await openHome("", { ...guild, members: guild.members.slice(0, 1) });
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.hotRaces)).toBeNull();
  });
});

describe("the faction board", () => {
  const pickFactionBoard = () => fireEvent.press(tile("One faction's standing"));

  it("shows a busy outline while the standings load, then the picker and the ranked members", async () => {
    await openHome("", testGuild(), { [REPUTATIONS]: never });
    await pickFactionBoard();
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.factionSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.rowSkeleton, HIDDEN)).toHaveLength(GUILD_HOME_SKELETON.factionRows);
    expect(screen.getByRole("progressbar", { name: GUILD_HOME_MESSAGES.loadingFaction })).toBeBusy();
    expect(screen.getByRole("button", { name: new RegExp(`^${LEADERBOARD_COPY.faction.label}`) })).toBeDisabled();
  });

  it("ranks the members by their standing with the faction most of them have met, and reads it out", async () => {
    const sent = await openHome("", testGuild(), { [REPUTATIONS]: ok(REPUTATION_ANSWER) });
    await pickFactionBoard();
    expect(await screen.findByLabelText("Test Faction One standing leaderboard")).toBeTruthy();
    expect(rowNames()).toEqual(["Test Character 1", "Test Character 2", "Test Character 3"]);
    expect(within(rows()[0]).getByText("Revered")).toBeTruthy();
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.status)).toHaveTextContent("One faction's standing: 3 of 3 shown · ranked by standing with Test Faction One");
    expect(screen.getByText("3 members have no standing with Test Faction One that we know of, so they're not ranked.")).toBeTruthy();
    expect(sent.filter((request) => request.route === REPUTATIONS).map((request) => request.params)).toEqual([{}]);
    expect(said()).toEqual(["One faction's standing: 3 of 3 shown · ranked by standing with Test Faction One"]);
  });

  it("asks for another faction from the picker, keeps ?faction= in the route, and reads the new ranking out", async () => {
    const sent = await openHome("", testGuild(), { [REPUTATIONS]: (_body, params) => ({ status: 200, data: params.faction === 2 ? SECOND_FACTION : REPUTATION_ANSWER }) });
    await pickFactionBoard();
    await screen.findByLabelText("Test Faction One standing leaderboard");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${LEADERBOARD_COPY.faction.label}`) }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Test Faction Two (2 members)" }));
    expect(await screen.findByLabelText("Test Faction Two standing leaderboard")).toBeTruthy();
    expect(screen).toHaveSearchParams({ board: "faction", faction: "2" });
    expect(sent.filter((request) => request.route === REPUTATIONS).map((request) => request.params)).toEqual([{}, { faction: 2 }]);
    expect(rowNames()).toEqual(["Test Character 4"]);
    expect(said()).toEqual([
      "One faction's standing: 3 of 3 shown · ranked by standing with Test Faction One",
      "One faction's standing: 1 of 1 shown · ranked by standing with Test Faction Two",
    ]);
  });

  it("opens on the board and faction a link names, and falls back to the faction the answer gives for one nobody has met", async () => {
    await openHome("?board=faction&faction=99", testGuild(), { [REPUTATIONS]: ok(REPUTATION_ANSWER) });
    expect(await screen.findByLabelText("Test Faction One standing leaderboard")).toBeTruthy();
    await waitFor(() => expect(screen).toHaveSearchParams({ board: "faction", faction: "1" }));
    expect(said()).toEqual([]);
  });

  it("says why the standings didn't load and tries again in place, keeping the board picked", async () => {
    let calls = 0;
    await openHome("?board=faction", testGuild(), { [REPUTATIONS]: () => (++calls === 1 ? fail() : { status: 200, data: REPUTATION_ANSWER }) });
    const failure = await screen.findByTestId(GUILD_HOME_TEST_IDS.factionError);
    expect(within(failure).getByText(LEADERBOARD_COPY.faction.problem)).toBeTruthy();
    expect(tile("One faction's standing").props.accessibilityState.selected).toBe(true);
    // Nothing to pick from yet: the error and its retry stand alone, with no disabled "Loading factions" picker beside them.
    expect(screen.queryByRole("button", { name: new RegExp(`^${LEADERBOARD_COPY.faction.label}`) })).toBeNull();
    await fireEvent.press(within(failure).getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findByLabelText("Test Faction One standing leaderboard")).toBeTruthy();
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.factionError)).toBeNull();
    expect(calls).toBe(2);
    expect(said()).toEqual([]);
  });

  it("says no reputation data yet when nobody has met a faction, with no picker", async () => {
    await openHome("?board=faction", testGuild(), { [REPUTATIONS]: ok({ faction_id: null, factions: [], standings: [] }) });
    expect(await screen.findByText(LEADERBOARD_COPY.faction.empty)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(`^${LEADERBOARD_COPY.faction.label}`) })).toBeNull();
  });

  it("asks for the standings again when a pull to refresh brings the guild again", async () => {
    const sent = await openHome("?board=faction", testGuild(), { [REPUTATIONS]: ok(REPUTATION_ANSWER) });
    await screen.findByLabelText("Test Faction One standing leaderboard");
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.screen).props.refreshControl.props.onRefresh());
    await waitFor(() => expect(sent.filter((request) => request.route === REPUTATIONS)).toHaveLength(2));
    expect(sent.filter((request) => request.route === ASK)).toHaveLength(2);
  });
});

describe("loading and not loading Home", () => {
  it("sketches the shout-out, the Arena's tiles and rows, the heroes, the quests and the hot races while the guild loads, as one busy region", async () => {
    api(testGuild(), { [ASK]: never });
    await renderApp(PAGE);
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: GUILD_MESSAGES.loading })).toBeBusy();
    for (const id of [GUILD_HOME_TEST_IDS.shoutoutSkeleton, GUILD_HOME_TEST_IDS.arenaSkeleton, GUILD_HOME_TEST_IDS.heroesSkeleton, GUILD_HOME_TEST_IDS.questsSkeleton, GUILD_HOME_TEST_IDS.changeBoardSkeleton, GUILD_HOME_TEST_IDS.racesSkeleton]) {
      expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.tileSkeleton, HIDDEN)).toHaveLength(boardGroups().length * GUILD_HOME_SKELETON.tilesPerGroup);
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.rowSkeleton, HIDDEN)).toHaveLength(GUILD_HOME_SKELETON.rows);
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.heroSkeleton, HIDDEN)).toHaveLength(GUILD_HOME_SKELETON.heroCards);
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.questSkeleton, HIDDEN)).toHaveLength(GUILD_HOME_SKELETON.questRows);
    expect(screen.getAllByTestId(GUILD_HOME_TEST_IDS.raceSkeleton, HIDDEN)).toHaveLength(GUILD_HOME_SKELETON.raceCards);
  });

  it("reads a picked board's line once, and stays silent when a later pull to refresh changes its counts", async () => {
    let calls = 0;
    await openHome("", testGuild(), { [ASK]: () => ({ status: 200, data: ++calls > 1 ? testGuild({ members: testGuildMembers().slice(0, 4) }) : testGuild() }) });
    await fireEvent.press(tile("Killing blows"));
    await waitFor(() => expect(said()).toEqual(["Killing blows: 6 of 6 shown"]));
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.screen).props.refreshControl.props.onRefresh());
    await waitFor(() => expect(screen.getByTestId(GUILD_HOME_TEST_IDS.status)).toHaveTextContent("Killing blows: 4 of 4 shown"));
    expect(said()).toEqual(["Killing blows: 6 of 6 shown"]);
  });

  it("says a pull to refresh that failed with Home on screen, keeps what was loaded, and clears it when a pull works", async () => {
    let calls = 0;
    api(testGuild(), { [ASK]: () => (++calls === 2 ? fail() : { status: 200, data: testGuild() }) });
    await renderApp(PAGE);
    await screen.findByTestId(GUILD_HOME_TEST_IDS.home);
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.screen).props.refreshControl.props.onRefresh());
    expect(await screen.findByTestId(GUILD_TEST_IDS.loadProblem)).toBeTruthy();
    expect(screen.getByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
    await act(async () => screen.getByTestId(GUILD_TEST_IDS.screen).props.refreshControl.props.onRefresh());
    await waitFor(() => expect(screen.queryByTestId(GUILD_TEST_IDS.loadProblem)).toBeNull());
  });

  it("shows no Home while the roster is still being collected", async () => {
    api(testGuild({ roster_updated_at: null, members: [] }));
    await renderApp(PAGE);
    expect(await screen.findByTestId(GUILD_TEST_IDS.state)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_HOME_TEST_IDS.home)).toBeNull();
  });
});

describe("tabs and Home's route", () => {
  it("keeps the board and the viewer when the tab changes and comes back", async () => {
    await openHome("?me=test-character-2&board=killing-blows");
    await fireEvent.press(screen.getByRole("tab", { name: "Roster" }));
    await screen.findByTestId(GUILD_TEST_IDS.roster);
    expect(screen).toHaveSearchParams({ tab: "roster", me: "test-character-2", board: "killing-blows" });
    await fireEvent.press(screen.getByRole("tab", { name: "Home" }));
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.resultsHeading)).toHaveTextContent("Killing blows");
    expect(home()).toBeTruthy();
    expect(within(rows()[1]).getByText(LEADERBOARD_COPY.list.you)).toBeTruthy();
  });
});
