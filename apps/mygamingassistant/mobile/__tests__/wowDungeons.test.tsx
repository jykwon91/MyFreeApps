import { DUNGEON_FOOTNOTE } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonFootnoteCopy";
import { DUNGEON_LOOT_EMPTY, DUNGEON_SECTIONS_COPY, FOREVER_DUNGEON_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { bossCountText, chanceText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { questsForFaction } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { bossesInRunOrder } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonSections";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import type { DungeonsData } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonsData";
import { instanceLevelText } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { DUNGEON_SKELETON, DUNGEON_TEST_ID, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES, DUNGEONS_SKELETON_ROWS, DUNGEONS_TEST_ID } from "../src/constants/wowDungeons";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons", () => ({
  loadDungeons: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons").loadDungeons),
}));

const HIDDEN = { includeHiddenElements: true };
const LIST = "/wow-forever/dungeons";
const load = jest.mocked(loadDungeons);
let real: () => Promise<DungeonsData>;
let data: DungeonsData;

const dungeon = (slug: string): Dungeon => {
  const found = data.dungeons.find((each) => each.slug === slug);
  if (!found) throw new Error(`no ${slug}`);
  return found;
};
const page = (slug: string) => `${LIST}/${slug}`;

async function open(slug: string) {
  await renderApp(page(slug));
  await screen.findByTestId(DUNGEON_TEST_IDS.where);
}

beforeAll(async () => {
  real = jest.requireActual("@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons").loadDungeons;
  data = await real();
});
beforeEach(() => load.mockClear());

describe("the dungeon list", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Dungeons, Levels, entrances, quests, bosses and loot\./ }));
    expect(await screen.findByTestId(DUNGEONS_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("lists every dungeon lowest level first, each with its level, zone and boss count", async () => {
    await renderApp(LIST);
    await screen.findAllByTestId(DUNGEON_TEST_IDS.row);
    const rows = screen.getAllByTestId(DUNGEON_TEST_IDS.row);
    expect(rows).toHaveLength(data.dungeons.length);
    const deadmines = dungeon("deadmines");
    const row = within(rows[data.dungeons.indexOf(deadmines)]);
    expect(row.getByText(new RegExp(`^${deadmines.name}`))).toBeTruthy();
    expect(row.getByText(new RegExp(`^${instanceLevelText(deadmines)} · Westfall · ${bossCountText(deadmines.bosses.length)}$`))).toBeTruthy();
  });

  it("tags the dungeons Forever added in words, and no others", async () => {
    await renderApp(LIST);
    await screen.findAllByTestId(DUNGEON_TEST_IDS.row);
    expect(screen.getAllByTestId(DUNGEON_TEST_IDS.newTag)).toHaveLength(data.dungeons.filter((each) => each.newInForever).length);
    expect(screen.getAllByText(DUNGEONS_MESSAGES.newInForever).length).toBeGreaterThan(0);
  });

  it("has the About row with the client build, and no subtitle or addon card", async () => {
    await renderApp(LIST);
    await screen.findAllByTestId(DUNGEON_TEST_IDS.row);
    await fireEvent.press(screen.getByRole("button", { name: DUNGEON_FOOTNOTE.summary }));
    expect(await screen.findByText(DUNGEON_FOOTNOTE.paragraphs(data.clientBuild)[0])).toBeTruthy();
    expect(screen.queryByText(/Every dungeon's level/)).toBeNull();
    expect(screen.queryByText(/addon/i)).toBeNull();
    expect(within(screen.getByTestId(DUNGEONS_TEST_ID)).getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });

  it("opens a dungeon's page from its row, and Back returns to the list", async () => {
    await renderApp(LIST);
    await screen.findAllByTestId(DUNGEON_TEST_IDS.row);
    await fireEvent.press(within(screen.getAllByTestId(DUNGEON_TEST_IDS.row)[data.dungeons.indexOf(dungeon("deadmines"))]).getByRole("button"));
    expect(screen).toHavePathname(page("deadmines"));
    await act(async () => router.back());
    expect(screen).toHavePathname(LIST);
  });

  it("says it couldn't load the list and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(LIST);
    await fireEvent.press(await screen.findByRole("button", { name: DUNGEONS_MESSAGES.retry }));
    expect(await screen.findAllByTestId(DUNGEON_TEST_IDS.row)).toHaveLength(data.dungeons.length);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("while the data loads", () => {
  it("draws the list's rows as an outline", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(LIST);
    expect(await screen.findAllByTestId(DUNGEON_TEST_IDS.row, HIDDEN)).toHaveLength(DUNGEONS_SKELETON_ROWS);
    expect(screen.getByLabelText(DUNGEONS_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });

  it("draws the page's pieces as an outline under the same test ids the loaded page uses", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(page("deadmines"));
    const outline = async (id: string) => (await screen.findAllByTestId(id, HIDDEN)).length;
    expect(await outline(DUNGEON_TEST_IDS.fact)).toBe(DUNGEON_SKELETON.facts);
    expect(await outline(DUNGEON_TEST_IDS.flight)).toBe(1);
    expect(await outline(DUNGEON_TEST_IDS.door)).toBe(DUNGEON_SKELETON.doors);
    expect(await outline(DUNGEON_TEST_IDS.line)).toBe(DUNGEON_SKELETON.lines);
    expect(await outline(DUNGEON_TEST_IDS.step)).toBe(DUNGEON_SKELETON.lines * DUNGEON_SKELETON.steps);
    expect(await outline(DUNGEON_TEST_IDS.boss)).toBe(DUNGEON_SKELETON.bosses);
    for (const id of [DUNGEON_TEST_IDS.header, DUNGEON_TEST_IDS.where, DUNGEON_TEST_IDS.factionBar, DUNGEON_TEST_IDS.beforeYouGo, DUNGEON_TEST_IDS.quests, DUNGEON_TEST_IDS.bosses]) expect(await outline(id)).toBe(1);
    expect(screen.getByLabelText(DUNGEONS_MESSAGES.loadingDungeon, HIDDEN)).toBeTruthy();
  });
});

describe("a Classic dungeon's page", () => {
  it("shows its name, nicknames, and When you can go with a source tag on each fact", async () => {
    await open("deadmines");
    const deadmines = dungeon("deadmines");
    expect(screen.getAllByText(deadmines.name).length).toBeGreaterThan(0);
    expect(screen.getByText(DUNGEONS_MESSAGES.alsoCalled(deadmines.aliases))).toBeTruthy();
    const facts = screen.getAllByTestId(DUNGEON_TEST_IDS.fact).map((fact) => within(fact).queryAllByText(/./)[0]?.props.children);
    expect(facts).toEqual([DUNGEONS_MESSAGES.recommendedLevel, DUNGEONS_MESSAGES.lowestLevel, DUNGEONS_MESSAGES.groupSize, DUNGEONS_MESSAGES.key]);
    expect(screen.getByText(instanceLevelText(deadmines))).toBeTruthy();
  });

  it("says where it is: the zone, the door with its coordinates, each faction's nearest flight path with yards, and its World Map, with no Directions", async () => {
    await open("deadmines");
    const where = within(screen.getByTestId(DUNGEON_TEST_IDS.where));
    expect(where.getByText(/^Westfall/)).toBeTruthy();
    expect(screen.getByTestId(DUNGEON_TEST_IDS.door)).toHaveTextContent(/^Entrance · \d+\.\d, \d+\.\d$/);
    const flights = within(screen.getByTestId(DUNGEON_TEST_IDS.flight));
    expect(flights.getByText(DUNGEONS_MESSAGES.flightHeading)).toBeTruthy();
    expect(flights.getByText(/Alliance:/)).toBeTruthy();
    expect(flights.getByText(/Horde:/)).toBeTruthy();
    expect(flights.getAllByText(/^\(~[\d,]+ yd\)$/)).toHaveLength(2);
    expect(screen.queryByText(/Directions/)).toBeNull();
    await fireEvent.press(where.getByRole("link", { name: FOREVER_DUNGEON_COPY.entranceLink }));
    expect(screen).toHavePathname("/wow-forever/map");
    // Westfall, where the Deadmines' entrance is.
    // The link's own params; the map adds its view to them.
    expect(screen).toHaveSearchParams(expect.objectContaining({ m: "1436" }));
  });

  it("lists the bosses in order, each shut under its drop count, and opens one to its loot with the chance read as a drop chance", async () => {
    await open("deadmines");
    const deadmines = dungeon("deadmines");
    const first = deadmines.bosses[0];
    const bosses = screen.getAllByTestId(DUNGEON_TEST_IDS.boss);
    expect(bosses).toHaveLength(deadmines.bosses.length);
    expect(screen.getByRole("header", { name: bossCountText(deadmines.bosses.length) })).toBeTruthy();
    expect(within(bosses[0]).getByText(`1. ${first.name}`)).toBeTruthy();
    expect(within(bosses[0]).getByText(DUNGEONS_MESSAGES.bossDrops(first.loot?.length ?? 0), HIDDEN)).toBeTruthy();
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.loot)).toHaveLength(0);
    await fireEvent.press(within(bosses[0]).getByRole("button", { name: new RegExp(`^1\\. ${first.name}`) }));
    const loot = within(bosses[0]).getAllByTestId(DUNGEON_TEST_IDS.loot);
    expect(loot).toHaveLength(first.loot?.length ?? 0);
    const top = first.loot?.[0];
    if (!top) throw new Error("no loot");
    expect(within(loot[0]).getByRole("button", { name: new RegExp(`${top.name}.*${chanceText(top.chance)} ${DUNGEONS_MESSAGES.dropChance}`) })).toBeTruthy();
  });

  it("a dungeon run in parts lists its bosses under each part's name, numbered on through the parts, with Classic's tag", async () => {
    await open("blackrock-spire");
    const parts = screen.getAllByTestId(DUNGEON_TEST_IDS.bossPart).map((part) => part.props.children);
    expect(parts).toEqual(["Lower Blackrock Spire", "Upper Blackrock Spire"]);
    expect(screen.getByText(DUNGEON_SECTIONS_COPY.note)).toBeTruthy();
    const titles = screen.getAllByTestId(DUNGEON_TEST_IDS.boss).map((boss) => within(boss).getByText(/^\d+\. /).props.children);
    const expected = bossesInRunOrder(dungeon("blackrock-spire")).map(({ boss }, index) => DUNGEONS_MESSAGES.bossTitle(index + 1, boss.name));
    expect(titles).toEqual(expected);
    expect(titles[0]).toBe("1. Highlord Omokk");
  });

  it("a dungeon that isn't split has no part headings", async () => {
    await open("deadmines");
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.bossPart)).toHaveLength(0);
    expect(screen.queryByText(DUNGEON_SECTIONS_COPY.note)).toBeNull();
  });

  it("says why a boss lists nothing, and has no jump list or Show on map", async () => {
    await open("stormwind-stockade");
    const stockade = dungeon("stormwind-stockade");
    const bare = stockade.bosses.findIndex((boss) => boss.loot === null || boss.loot.length === 0);
    if (bare >= 0) {
      const boss = stockade.bosses[bare];
      expect(within(screen.getAllByTestId(DUNGEON_TEST_IDS.boss)[bare]).getByText(boss.loot === null ? DUNGEON_LOOT_EMPTY.noList : DUNGEON_LOOT_EMPTY.notInForever, HIDDEN)).toBeTruthy();
    }
    expect(screen.queryByText(/jump to/i)).toBeNull();
    expect(screen.queryByText(/Show on map/i)).toBeNull();
  });

  it("puts the About row last, with the client build", async () => {
    await open("deadmines");
    await fireEvent.press(screen.getByRole("button", { name: DUNGEON_FOOTNOTE.summary }));
    expect(await screen.findByText(DUNGEON_FOOTNOTE.paragraphs(data.clientBuild)[0])).toBeTruthy();
    expect(within(screen.getByTestId(DUNGEON_TEST_ID)).getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });
});

describe("a dungeon Forever added", () => {
  it("lists its bosses unnumbered in the game's order, says its loot isn't known, and has no Before you go", async () => {
    await open("excavation-site-wetlands");
    const forever = dungeon("excavation-site-wetlands");
    expect(screen.queryByTestId(DUNGEON_TEST_IDS.beforeYouGo)).toBeNull();
    const names = screen.getAllByTestId(DUNGEON_TEST_IDS.boss).map((boss) => boss.props.children);
    expect(names).toEqual(forever.bosses.map((boss) => boss.name));
    expect(screen.getByText(/isn't known yet for Forever's new dungeons/)).toBeTruthy();
    expect(screen.queryAllByText(/^\d+\. /)).toHaveLength(0);
  });

  it("shows its quests from Blizzard's data shut under a count, each opening in place to its text", async () => {
    await open("excavation-site-wetlands");
    const forever = dungeon("excavation-site-wetlands");
    const shown = questsForFaction(forever.foreverQuests, FACTION.alliance);
    expect(screen.getByText(DUNGEONS_MESSAGES.questsSummary(shown.length, "Alliance"), HIDDEN)).toBeTruthy();
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.quest)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^Quests, ${shown.length} quests`) }));
    const rows = screen.getAllByTestId(DUNGEON_TEST_IDS.quest);
    expect(rows).toHaveLength(shown.length);
    expect(screen.getByText(DUNGEONS_MESSAGES.foreverQuests.source)).toBeTruthy();
    const withText = shown.findIndex((quest) => quest.description);
    await fireEvent.press(within(rows[withText]).getByRole("button", { name: new RegExp(`^${shown[withText].title}`) }));
    expect(within(rows[withText]).getByText(shown[withText].description)).toBeTruthy();
  });

  it("says we don't know where the entrance is when the client gives no area", async () => {
    await open("the-hall-of-thanes");
    expect(screen.getByText(DUNGEONS_MESSAGES.noPlace)).toBeTruthy();
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.door)).toHaveLength(0);
    expect(screen.getAllByText(DUNGEONS_MESSAGES.notKnown).length).toBeGreaterThan(0);
  });
});

describe("a dungeon that isn't listed", () => {
  it("says so and offers the list, which replaces it so Back goes where the bad link came from", async () => {
    await renderApp("/wow-forever/dungeons/not-a-dungeon");
    expect(await screen.findByText(DUNGEONS_MESSAGES.notFoundTitle)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DUNGEONS_MESSAGES.seeEvery }));
    await screen.findAllByTestId(DUNGEON_TEST_IDS.row);
    expect(screen).toHavePathname(LIST);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("tries the load again when the page is pulled down after it failed, with no character selected", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(page("deadmines"));
    await screen.findByRole("button", { name: DUNGEONS_MESSAGES.retry });
    await act(async () => screen.getByTestId(DUNGEON_TEST_ID, HIDDEN).props.refreshControl.props.onRefresh());
    expect(await screen.findByTestId(DUNGEON_TEST_IDS.where)).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("says it couldn't load this dungeon and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(page("deadmines"));
    await fireEvent.press(await screen.findByRole("button", { name: DUNGEONS_MESSAGES.retry }));
    expect(await screen.findByTestId(DUNGEON_TEST_IDS.where)).toBeTruthy();
  });
});
