import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { HERBS_SHOWN } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GOLD_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/gold/goldConfig";
import { AH_BASICS, BAND_TIPS, CLASS_GOLD_TIPS, GATHERING_TIPS, GOLD_DONT_DO, SELL_ITEMS, VENDOR_ITEMS, tipsForLevel } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { FARMS_SHOWN, FARM_SORT, farmsFor, type GoldFarm } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { loadGoldFarms } from "@mygamingassistant/api-client/wow/gold/loadGoldFarms";
import { HERB_CHEAP_REASON } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { herbGoldRows } from "@mygamingassistant/api-client/wow/gold/herbGold";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { farmPlaceLine, farmRate } from "@mygamingassistant/api-client/wow/lib/gold/farmCardText";
import { farmLines } from "@mygamingassistant/api-client/wow/lib/gold/farmLines";
import { herbSkillStatus, herbSpotLine } from "@mygamingassistant/api-client/wow/lib/gold/herbRowText";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import type { GatheringData } from "@mygamingassistant/api-client/wow/types/gathering/gatheringData";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, StyleSheet } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_ID, GOLD_TEST_IDS } from "../src/constants/wowGold";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { store } from "../src/lib/store";
import { directionsParams } from "../test-support/directionsParams";
import { renderApp } from "../test-support/renderApp";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/gold/loadGoldFarms", () => ({
  loadGoldFarms: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gold/loadGoldFarms").loadGoldFarms),
}));
jest.mock("@mygamingassistant/api-client/wow/gathering/loadGatheringData", () => ({
  loadGatheringData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadGatheringData").loadGatheringData),
}));

const PAGE = "/wow-forever/gold";
const HIDDEN = { includeHiddenElements: true };
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const loadFarms = jest.mocked(loadGoldFarms);
const loadHerbs = jest.mocked(loadGatheringData);
const realFarms = jest.requireActual("@mygamingassistant/api-client/wow/gold/loadGoldFarms").loadGoldFarms as typeof loadGoldFarms;
const realHerbs = jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadGatheringData").loadGatheringData as typeof loadGatheringData;
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
let farms: readonly GoldFarm[];
let herbs: GatheringData;
let restore = () => undefined as void;

const setPlayer = (patch: { faction?: PlayerFaction; classId?: WowClassId; level?: number | null }) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "mage", level: 45, characterSlug: null, zoneId: null, position: null, ...patch });
const setSkill = (skill: number) => writeStored(CRAFT_SKILL_STORAGE_KEY, { herbalism: skill });
const noPrices = () => ({ [PRICES]: () => ({ status: 200, data: priceList([]) }), [STATE]: () => ({ status: 200, data: refreshState() }) });
const herbRows = (skill: number, level: number | null, faction: PlayerFaction = FACTION.alliance) =>
  herbGoldRows({ nodes: herbs.nodes, skill, faction, level, zoneById: herbs.zoneById, prices: null });

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findAllByTestId(GOLD_TEST_IDS.farmCard);
}

beforeAll(async () => {
  [farms, herbs] = await Promise.all([realFarms(), realHerbs(HERBALISM_GUIDE)]);
});

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, CRAFT_SKILL_STORAGE_KEY, GOLD_CHECKLIST_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  loadFarms.mockReset().mockImplementation(realFarms);
  loadHerbs.mockReset().mockImplementation(realHerbs);
  openURL.mockClear();
  restore = swapArchive(memoryArchive());
  serve(noPrices());
});
afterEach(() => restore());

describe("opening Making gold", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    setPlayer({});
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Making gold, A plan for your level, where to farm, what to sell\./ }));
    expect(await screen.findByTestId(GOLD_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("says who it is for, the price note and where the numbers come from, with no hand-off to a website", async () => {
    setPlayer({});
    await open();
    expect(screen.getByText(/checked 2026-11-05/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: GOLD_MESSAGES.aboutTitle }));
    expect(await screen.findByText(GOLD_COPY.priceNote)).toBeTruthy();
    expect(screen.queryByText(/wowhead/i)).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });
});

describe("your plan", () => {
  it("is the website's plan for the saved level: three numbered tips, and the rest folded until opened", async () => {
    setPlayer({ level: 45 });
    await open();
    const band = tipsForLevel(45);
    expect(screen.getByText(GOLD_COPY.plan.title(band.label))).toBeTruthy();
    const plan = band.top.map((tip) => tip.title);
    for (const title of plan) expect(screen.getByText(title)).toBeTruthy();
    const more = screen.getByTestId(GOLD_TEST_IDS.planMore);
    expect(screen.queryByText(band.more[0].title)).toBeNull();
    await fireEvent.press(within(more).getByRole("button", { name: GOLD_COPY.plan.more(band.more.length, band.label) }));
    expect(await screen.findByText(band.more[0].title)).toBeTruthy();
  });

  it("follows the level, and with none set gives the first band", async () => {
    setPlayer({ level: null });
    await renderApp(PAGE);
    expect(await screen.findByText(GOLD_COPY.plan.title(tipsForLevel(null).label))).toBeTruthy();
    expect(screen.getByTestId(GOLD_TEST_IDS.farmNeedLevel)).toBeTruthy();
    expect(screen.queryByTestId(GOLD_TEST_IDS.farmCard)).toBeNull();
  });

  it("gives every tip in every list its own key", () => {
    const lists = [...BAND_TIPS.flatMap((band) => [band.top, band.more]), ...CLASS_GOLD_TIPS.map((c) => c.tips), SELL_ITEMS, VENDOR_ITEMS];
    for (const list of lists) expect(new Set(list.map((tip) => tip.id)).size).toBe(list.length);
    expect(new Set(GOLD_DONT_DO.map((item) => item.id)).size).toBe(GOLD_DONT_DO.length);
    expect(new Set(AH_BASICS).size).toBe(AH_BASICS.length);
  });
});

describe("where to farm", () => {
  it("lists the website's five spots for level 45, with their rate, place and map coordinates and an icon on every item", async () => {
    setPlayer({ level: 45 });
    await open();
    const expected = farmsFor(farms, 45, { skinning: false, sort: FARM_SORT.gold });
    const cards = screen.getAllByTestId(GOLD_TEST_IDS.farmCard);
    expect(cards).toHaveLength(expected.length);
    expected.forEach((farm, index) => {
      const card = within(cards[index]);
      expect(card.getByText(GOLD_MESSAGES.rankLabel(index + 1, farm.name))).toBeTruthy();
      expect(card.getByText(farmPlaceLine(farm))).toBeTruthy();
      expect(card.getByText(farmRate(farm, false, null).headline)).toBeTruthy();
      expect(card.getAllByTestId(GOLD_TEST_IDS.farmLine).length).toBe(farmLines(farm, false, null).length);
    });
    for (const card of cards) {
      const withItem = farmLines(expected[cards.indexOf(card)], false, null).some((line) => line.parts.some((part) => part.kind === "item" && part.item.id > 0));
      if (withItem) expect(within(card).getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(GOLD_COPY.farm.range(45))).toBeTruthy();
    expect(within(cards[0]).getByText(/at auction prices/)).toBeTruthy();
  });

  it("gives each spot a Directions link that opens the map's route to it, as the website's does", async () => {
    setPlayer({ level: 45 });
    await open();
    const [farm] = farmsFor(farms, 45, { skinning: false, sort: FARM_SORT.gold });
    const card = within(screen.getAllByTestId(GOLD_TEST_IDS.farmCard)[0]);
    await fireEvent.press(card.getByRole("link", { name: `${GOLD_MESSAGES.farmDirections}: ${farm.name}` }));
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(directionsParams(farm));
  });

  it("sorts by cloth and counts Skinning in, as the website does", async () => {
    setPlayer({ level: 58 });
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Most cloth" }));
    const byCloth = farmsFor(farms, 58, { skinning: false, sort: FARM_SORT.cloth });
    expect(within(screen.getAllByTestId(GOLD_TEST_IDS.farmCard)[0]).getByText(GOLD_MESSAGES.rankLabel(1, byCloth[0].name))).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Most gold" }));
    const skinnable = screen.getAllByText(/^Skinnable:/).length;
    expect(skinnable).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("switch", { name: GOLD_COPY.farm.skinning }));
    expect(screen.queryByText(/^Skinnable:/)).toBeNull();
    expect(screen.getAllByText(/you skin: about/).length).toBeGreaterThan(0);
    const skinned = farmsFor(farms, 58, { skinning: true, sort: FARM_SORT.gold });
    expect(within(screen.getAllByTestId(GOLD_TEST_IDS.farmCard)[0]).getByText(farmRate(skinned[0], true, null).headline)).toBeTruthy();
  });

  it("draws the cloth a farm drops bold and the other items in a line plain, as the website does", async () => {
    setPlayer({ level: 45 });
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Most cloth" }));
    const card = within(screen.getAllByTestId(GOLD_TEST_IDS.farmCard)[0]);
    const byCloth = farmsFor(farms, 45, { skinning: false, sort: FARM_SORT.cloth });
    const items = farmLines(byCloth[0], false, null).flatMap((line) => line.parts).filter((part) => part.kind === "item");
    expect(items.length).toBeGreaterThan(0);
    for (const part of items) {
      const weight = StyleSheet.flatten(card.getAllByText(part.item.name)[0].props.style).fontWeight;
      expect(weight).toBe(part.strong ? "600" : "400");
    }
  });

  it("falls back to vendor prices, saying so, when the auction prices don't load", async () => {
    setPlayer({ level: 45 });
    serve({ [PRICES]: () => ({ status: 500, data: {} }), [STATE]: () => ({ status: 500, data: {} }) });
    await open();
    expect(screen.getAllByTestId(PRICE_TEST_IDS.failed).length).toBeGreaterThan(0);
    expect(within(screen.getAllByTestId(GOLD_TEST_IDS.farmCard)[0]).getByText("at vendor prices")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Most cloth" }));
    expect(screen.getAllByText(/keep it, players pay more than a vendor/).length).toBeGreaterThan(0);
  });

  it("draws a loading outline of the cards while the farms load, then the cards", async () => {
    setPlayer({ level: 45 });
    let release: (farms: readonly GoldFarm[]) => void = () => undefined;
    loadFarms.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await renderApp(PAGE);
    const skeleton = await screen.findByTestId(GOLD_TEST_IDS.farmSkeleton);
    expect(within(skeleton).getAllByTestId(GOLD_TEST_IDS.farmSkeletonCard)).toHaveLength(FARMS_SHOWN);
    // Each card keeps room for its Directions link, so the cards do not jump when they load.
    expect(within(skeleton).getAllByTestId(GOLD_TEST_IDS.directionsSkeleton)).toHaveLength(FARMS_SHOWN);
    expect(screen.queryByTestId(GOLD_TEST_IDS.farmCard)).toBeNull();
    await act(async () => release(farms));
    expect((await screen.findAllByTestId(GOLD_TEST_IDS.farmCard)).length).toBe(farmsFor(farms, 45, { skinning: false, sort: FARM_SORT.gold }).length);
    expect(screen.queryByTestId(GOLD_TEST_IDS.farmSkeleton)).toBeNull();
  });

  it("shows an error panel for a failed load and tries again in place", async () => {
    setPlayer({ level: 45 });
    loadFarms.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(GOLD_MESSAGES.farmsLoadError)).toBeTruthy();
    expect(screen.queryByTestId(GOLD_TEST_IDS.farmCard)).toBeNull();
    await fireEvent.press(screen.getAllByRole("button", { name: GOLD_MESSAGES.retry }).at(-1)!);
    expect((await screen.findAllByTestId(GOLD_TEST_IDS.farmCard)).length).toBeGreaterThan(0);
    expect(screen.queryByText(GOLD_MESSAGES.farmsLoadError)).toBeNull();
  });

  it("says so when no spot is listed for the level", async () => {
    setPlayer({ level: 45 });
    loadFarms.mockResolvedValue([]);
    await renderApp(PAGE);
    expect(await screen.findByTestId(GOLD_TEST_IDS.farmEmpty)).toBeTruthy();
  });
});

describe("your class and gathering", () => {
  it("shows the saved class's tips, and every class's from the switch", async () => {
    setPlayer({ classId: "rogue" });
    await open();
    const section = within(screen.getByTestId(GOLD_TEST_IDS.class));
    expect(section.getByText("Pick pockets before you kill")).toBeTruthy();
    expect(section.queryByText("Sell portals")).toBeNull();
    await fireEvent.press(section.getByRole("switch", { name: GOLD_COPY.class.all }));
    expect(section.getByText("Sell portals")).toBeTruthy();
    expect(section.getAllByTestId(GOLD_TEST_IDS.classGroup)).toHaveLength(CLASS_GOLD_TIPS.length);
    expect(CLASS_GOLD_TIPS.length).toBe(WOW_CLASSES.length);
  });

  it("names the three gathering professions, each with its icon", async () => {
    setPlayer({});
    await open();
    const cards = screen.getAllByTestId(GOLD_TEST_IDS.gatheringCard);
    expect(cards).toHaveLength(GATHERING_TIPS.length);
    GATHERING_TIPS.forEach((tip, index) => {
      expect(within(cards[index]).getByText(tip.profession)).toBeTruthy();
      expect(within(cards[index]).getByText(GOLD_COPY.gathering.pairsWith(tip.pairsWith))).toBeTruthy();
      expect(within(cards[index]).getAllByTestId(/^game-icon/, HIDDEN).length).toBe(1);
    });
  });
});

describe("gold from herbs", () => {
  const priced = (rows: readonly { itemId: number; name: string }[]) =>
    serve({
      [PRICES]: () => ({ status: 200, data: priceList([[rows[0].itemId, 60_000, rows[0].name], [rows[1].itemId, 5_000, rows[1].name]]) }),
      [STATE]: () => ({ status: 200, data: refreshState() }),
    });

  it("asks for a skill before it lists any herb", async () => {
    setPlayer({ level: 45 });
    await open();
    expect(screen.getByText(herbSkillStatus(null))).toBeTruthy();
    expect(screen.queryByTestId(GOLD_TEST_IDS.herbRow)).toBeNull();
  });

  it("lists herbs by price with a verdict, 'not worth the trip' and where else they grow", async () => {
    setPlayer({ level: 45 });
    setSkill(200);
    const rows = herbRows(200, 45);
    expect(rows.length).toBeGreaterThan(2);
    priced(rows);
    await open();
    const herbRowsShown = await screen.findAllByTestId(GOLD_TEST_IDS.herbRow);
    expect(herbRowsShown).toHaveLength(rows.length);
    const first = within(herbRowsShown[0]);
    expect(first.getByText(rows[0].name)).toBeTruthy();
    expect(first.getByText(formatCost(60_000) + " each")).toBeTruthy();
    expect(first.getByText(herbSpotLine(rows[0]))).toBeTruthy();
    expect(first.getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const second = within(herbRowsShown[1]);
    expect(second.getByText(formatCost(5_000) + " each")).toBeTruthy();
    const badge = second.getByTestId(GOLD_TEST_IDS.herbCheap);
    expect(badge.props.accessible).toBe(true);
    expect(badge.props.accessibilityLabel).toBe(GOLD_COPY.herbs.cheap);
    expect(badge.props.accessibilityHint).toBe(HERB_CHEAP_REASON);
    const summary = within(screen.getByTestId(GOLD_TEST_IDS.herbSummary));
    expect(summary.getByText(/^Look for:/)).toBeTruthy();
    // Each herb the summary names is an item link with its icon, like the rows below.
    expect(summary.getByRole("button", { name: new RegExp(`^${rows[0].name}`) })).toBeTruthy();
    expect(summary.getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(GOLD_TEST_IDS.herbCheap)).toHaveLength(1);
    expect(screen.getAllByTestId(GOLD_TEST_IDS.herbPrice).length).toBe(herbRowsShown.length);
  });

  it("gives the best herb spot, and each other spot, a Directions link to it", async () => {
    setPlayer({ level: 45 });
    setSkill(200);
    const rows = herbRows(200, 45);
    const withOthers = rows.findIndex((row) => row.others.length > 0);
    expect(withOthers).toBeGreaterThanOrEqual(0);
    priced(rows);
    await open();
    const row = within((await screen.findAllByTestId(GOLD_TEST_IDS.herbRow))[withOthers]);
    const best = rows[withOthers];
    expect(row.getByRole("link", { name: DIRECTIONS_COPY.directionsTo(`${best.name} in ${best.spot.zoneName}`) })).toBeTruthy();
    const others = within(row.getByTestId(GOLD_TEST_IDS.herbOthers));
    for (const other of best.others) expect(others.getByRole("link", { name: DIRECTIONS_COPY.directionsTo(`${best.name} in ${other.spot.zoneName}`) })).toBeTruthy();
    await fireEvent.press(others.getByRole("link", { name: DIRECTIONS_COPY.directionsTo(`${best.name} in ${best.others[0].spot.zoneName}`) }));
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(expect.objectContaining({ dir: "1" }));
  });

  it("says the herb has no auction price when prices loaded but nobody sells it", async () => {
    setPlayer({ level: 45 });
    setSkill(200);
    await open();
    await screen.findAllByTestId(GOLD_TEST_IDS.herbRow);
    expect(screen.getAllByText(PRICE_MESSAGES.noPrice).length).toBeGreaterThan(0);
  });

  it("never repeats a herb or a zone within a list, whatever the skill, level and side", () => {
    for (const faction of [FACTION.alliance, FACTION.horde]) {
      for (const skill of [1, 50, 100, 150, 200, 250, 300]) {
        for (const level of [null, 15, 30, 45, 60]) {
          const rows = herbRows(skill, level, faction);
          expect(new Set(rows.map((row) => row.itemId)).size).toBe(rows.length);
          for (const row of rows) {
            const zones = [row.spot.zoneId, ...row.others.map((other) => other.spot.zoneId)];
            expect(new Set(zones).size).toBe(zones.length);
          }
        }
      }
    }
  });

  it("draws a loading outline of the herb cards, each with room for its Directions link, while where herbs grow loads", async () => {
    setPlayer({ level: 45 });
    setSkill(200);
    loadHerbs.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    const skeleton = await screen.findByTestId(GOLD_TEST_IDS.herbsSkeleton);
    expect(within(skeleton).getAllByTestId(GOLD_TEST_IDS.directionsSkeleton)).toHaveLength(HERBS_SHOWN);
  });

  it("retries a failed load of where herbs grow in place", async () => {
    setPlayer({ level: 45 });
    setSkill(200);
    loadHerbs.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(GOLD_COPY.herbs.loadError)).toBeTruthy();
    await fireEvent.press(screen.getAllByRole("button", { name: GOLD_MESSAGES.retry }).at(-1)!);
    expect((await screen.findAllByTestId(GOLD_TEST_IDS.herbRow)).length).toBeGreaterThan(0);
  });

  it("has an empty state that names what hid every herb", async () => {
    setPlayer({ level: 1 });
    setSkill(1);
    await renderApp(PAGE);
    expect(await screen.findByTestId(GOLD_TEST_IDS.herbEmpty)).toBeTruthy();
  });
});

describe("keeping and the don't list", () => {
  it("lists what to keep and vendor, and the auction house basics", async () => {
    setPlayer({});
    await open();
    const sell = within(screen.getByTestId(GOLD_TEST_IDS.sell));
    for (const tip of [SELL_ITEMS[0], VENDOR_ITEMS[0]]) expect(sell.getByText(tip.title)).toBeTruthy();
    for (const basic of AH_BASICS) expect(sell.getByText(`•  ${basic}`)).toBeTruthy();
  });

  it("ticks a mistake off, counts them, saves them, and Reset says how many with an Undo", async () => {
    setPlayer({});
    await open();
    const section = within(screen.getByTestId(GOLD_TEST_IDS.dont));
    expect(section.getByText(GOLD_COPY.dont.done(0, GOLD_DONT_DO.length))).toBeTruthy();
    expect(section.queryByRole("button", { name: GOLD_COPY.dont.reset })).toBeNull();
    await fireEvent.press(section.getByRole("checkbox", { name: GOLD_DONT_DO[0].title }));
    await fireEvent.press(section.getByRole("checkbox", { name: GOLD_DONT_DO[1].title }));
    expect(section.getByText(GOLD_COPY.dont.done(2, GOLD_DONT_DO.length))).toBeTruthy();
    expect([...stringIdStore(GOLD_CHECKLIST_STORAGE_KEY).read()].sort()).toEqual([GOLD_DONT_DO[0].id, GOLD_DONT_DO[1].id].sort());
    await fireEvent.press(section.getByRole("button", { name: GOLD_COPY.dont.reset }));
    expect(stringIdStore(GOLD_CHECKLIST_STORAGE_KEY).read().size).toBe(0);
    expect(screen.getByText("Reset 2 ticks")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(stringIdStore(GOLD_CHECKLIST_STORAGE_KEY).read().size).toBe(2);
  });
});
