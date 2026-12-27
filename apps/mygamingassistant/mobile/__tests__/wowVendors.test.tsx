import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { PVP_RANK_REWARDS, PVP_REWARDS_SOURCE, PVP_REWARDS_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/pvpRankRewards";
import { VENDOR_ITEMS_CHECK } from "@mygamingassistant/api-client/wow/data/vendors/vendorItemsCheck";
import { VENDOR_NAMES_SHOWN, VENDOR_SECTION_TITLE, VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { savedGearSpec } from "@mygamingassistant/api-client/wow/lib/auctionHouse/savedGearSpec";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { buildVendorView } from "@mygamingassistant/api-client/wow/lib/vendors/buildVendorView";
import { loadVendors } from "@mygamingassistant/api-client/wow/lib/vendors/loadVendors";
import { vendorCountText, vendorPriceText } from "@mygamingassistant/api-client/wow/lib/vendors/vendorPickText";
import { spotText } from "@mygamingassistant/api-client/wow/lib/vendors/spotText";
import type { VendorData } from "@mygamingassistant/api-client/wow/types/vendors/vendorData";
import type { VendorView } from "@mygamingassistant/api-client/wow/types/vendors/vendorView";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { GearData } from "@mygamingassistant/api-client/wow/types/gearData";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Linking } from "react-native";
import { VENDORS_COUNT_ANNOUNCE_DELAY_MS, VENDORS_MESSAGES, VENDORS_SKELETON, VENDORS_TEST_ID, VENDORS_TEST_IDS } from "../src/constants/wowVendors";
import { directionsParams } from "../test-support/directionsParams";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/vendors/loadVendors", () => ({
  loadVendors: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/vendors/loadVendors").loadVendors),
}));

const PAGE = "/wow-forever/vendors";
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadVendors);
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let vendors: VendorData;
let list: ClientItemList;
let gear: GearData;

const setPlayer = (patch: { faction?: PlayerFaction; classId?: string; level?: number | null }) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: null, zoneId: null, position: null, ...patch });
const viewFor = (classId: WowClassId, faction: PlayerFaction, level: number, showAll = false): VendorView =>
  buildVendorView({ data: vendors, list, gear, viewer: { classId, specId: savedGearSpec(classId), faction, level }, worn: null, showAll });

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(VENDORS_TEST_IDS.pvp);
}

beforeAll(async () => {
  [vendors, list, gear] = await Promise.all([loadVendors(), loadClientItems(), loadGearData()]);
  load.mockClear();
});

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  load.mockClear();
  openURL.mockClear();
  announce.mockClear();
});

describe("opening the vendors", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Vendors, Gear worth buying for your class, and where\./ }));
    expect(await screen.findByTestId(VENDORS_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("says who it is for, and where the list comes from with the check against Blizzard's item API", async () => {
    setPlayer({});
    await open();
    expect(screen.getByText(VENDOR_TEXT.subtitle)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: VENDORS_MESSAGES.aboutTitle }));
    expect(await screen.findByText(VENDOR_TEXT.apiCheck(VENDOR_ITEMS_CHECK))).toBeTruthy();
    expect(screen.getByText(VENDOR_TEXT.notCompared)).toBeTruthy();
  });

  it("shows what the website shows for a level 60 Alliance warlock: the same count, sections, vendors and items", async () => {
    setPlayer({});
    await open();
    const view = viewFor("warlock", FACTION.alliance, 60);
    expect(screen.getByText(vendorCountText(view))).toBeTruthy();
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.section)).toHaveLength(view.sections.length);
    for (const section of view.sections) expect(screen.getByText(VENDOR_SECTION_TITLE[section.id])).toBeTruthy();
    const cards = screen.getAllByTestId(VENDORS_TEST_IDS.card);
    expect(cards).toHaveLength(view.sections.reduce((total, section) => total + section.cards.length, 0));
    const [first] = view.sections[0].cards;
    const card = within(cards[0]);
    expect(card.getByText(first.vendors[0].name)).toBeTruthy();
    expect(card.getAllByTestId(VENDORS_TEST_IDS.pick)).toHaveLength(first.picks.length);
    const pick = within(card.getAllByTestId(VENDORS_TEST_IDS.pick)[0]);
    expect(pick.getByText(first.picks[0].item.name)).toBeTruthy();
    expect(pick.getByTestId(VENDORS_TEST_IDS.price).props.children).toBe(vendorPriceText(first.picks[0].price));
  });

  it("puts an icon before every item name, and a vendor's places with their map coordinates but no hand-off to a website", async () => {
    setPlayer({});
    await open();
    for (const pick of screen.getAllByTestId(VENDORS_TEST_IDS.pick)) expect(within(pick).getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const view = viewFor("warlock", FACTION.alliance, 60);
    const place = view.sections.flatMap((s) => s.cards).flatMap((c) => c.vendors).flatMap((v) => v.places).find((p) => p.kind === "spot");
    if (place?.kind !== "spot") throw new Error("no open-world vendor");
    expect(screen.getAllByText(spotText(place)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/wowhead/i)).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("gives each place a vendor stands a Directions link to it, and none to a vendor inside an instance", async () => {
    setPlayer({});
    await open();
    const vendors = viewFor("warlock", FACTION.alliance, 60).sections.flatMap((s) => s.cards).flatMap((c) => c.vendors);
    const spots = vendors.flatMap((v) => v.places.filter((p) => p.kind === "spot").map((place) => ({ vendor: v, place })));
    expect(spots.length).toBeGreaterThan(0);
    const [{ vendor, place }] = spots;
    const hallLinks = within(screen.getByTestId(VENDORS_TEST_IDS.pvp)).getAllByRole("link", { name: /^Directions to / });
    expect(screen.getAllByRole("link", { name: /^Directions to / })).toHaveLength(spots.length + hallLinks.length);
    const [link] = screen.getAllByRole("link", { name: DIRECTIONS_COPY.directionsTo(vendor.name) });
    await fireEvent.press(link);
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(directionsParams(place));
  });

  it("has a Directions link on the hall of the PvP quartermaster", async () => {
    setPlayer({});
    await open();
    const hall = within(screen.getAllByTestId(VENDORS_TEST_IDS.hall)[0]);
    expect(hall.getByRole("link", { name: /^Directions to / })).toBeTruthy();
  });

  it("follows the saved class and level", async () => {
    setPlayer({ level: 20, classId: "warrior" });
    await open();
    const view = viewFor("warrior", FACTION.alliance, 20);
    expect(screen.getByText(vendorCountText(view))).toBeTruthy();
  });

  it("lists the Horde's vendors for a Horde player", async () => {
    setPlayer({ faction: FACTION.horde });
    await open();
    expect(screen.getByText(vendorCountText(viewFor("warlock", FACTION.horde, 60)))).toBeTruthy();
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.hall)).toHaveLength(1);
  });

  it("shows weaker items too from the switch, in the route, without adding to Back", async () => {
    setPlayer({});
    await open();
    const weaker = viewFor("warlock", FACTION.alliance, 60, true);
    await fireEvent.press(screen.getByRole("switch", { name: VENDORS_MESSAGES.showAll }));
    expect(screen).toHaveSearchParams({ all: "1" });
    expect(await screen.findByText(vendorCountText(weaker))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts with weaker items showing from a link's ?all=1", async () => {
    setPlayer({});
    await open(`${PAGE}?all=1`);
    expect(screen.getByText(vendorCountText(viewFor("warlock", FACTION.alliance, 60, true)))).toBeTruthy();
    expect(screen.getByRole("switch", { name: VENDORS_MESSAGES.showAll }).props.accessibilityState.checked).toBe(true);
  });

  it("folds a long vendor list to the first few, with a button for the rest", async () => {
    setPlayer({ classId: "druid" });
    await open(`${PAGE}?all=1`);
    const long = viewFor("druid", FACTION.alliance, 60, true).sections.flatMap((s) => s.cards).find((card) => card.vendors.length > VENDOR_NAMES_SHOWN);
    if (!long) throw new Error("no card has more than the first few vendors");
    const more = long.vendors.length - VENDOR_NAMES_SHOWN;
    const button = screen.getAllByRole("button", { name: VENDORS_MESSAGES.showMore(more) })[0];
    const before = screen.getAllByTestId(VENDORS_TEST_IDS.vendor).length;
    await fireEvent.press(button);
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.vendor).length).toBe(before + more);
    expect((await screen.findAllByRole("button", { name: VENDORS_MESSAGES.showFewer })).length).toBeGreaterThan(0);
  });
});

describe("the PvP rank gear", () => {
  it("lists each rank's reward, your side's hall and a link to Blizzard's article that opens outside the app", async () => {
    setPlayer({});
    await open();
    const pvp = within(screen.getByTestId(VENDORS_TEST_IDS.pvp));
    expect(pvp.getByText(PVP_REWARDS_TEXT.title)).toBeTruthy();
    for (const { rank, reward } of PVP_RANK_REWARDS) {
      expect(pvp.getAllByText(PVP_REWARDS_TEXT.rankLabel(rank)).length).toBeGreaterThan(0);
      expect(pvp.getAllByText(reward).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.hall)).toHaveLength(1);
    await fireEvent.press(pvp.getByRole("link", { name: PVP_REWARDS_SOURCE.label }));
    expect(openURL).toHaveBeenCalledWith(PVP_REWARDS_SOURCE.url);
  });
});

describe("reading the count aloud", () => {
  it("says nothing when the screen opens, and the new count once a change settles", async () => {
    jest.useFakeTimers();
    setPlayer({});
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(VENDORS_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("switch", { name: VENDORS_MESSAGES.showAll }));
    await act(async () => jest.advanceTimersByTimeAsync(VENDORS_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(announce.mock.calls.map(([message]) => message)).toEqual([vendorCountText(viewFor("warlock", FACTION.alliance, 60, true))]);
  });
});

describe("while the data loads and when it can't", () => {
  it("draws the results as an outline under the same test ids the loaded screen uses, with the filters already there", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(await screen.findAllByTestId(VENDORS_TEST_IDS.card, HIDDEN)).toHaveLength(VENDORS_SKELETON.cards);
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.pick, HIDDEN)).toHaveLength(VENDORS_SKELETON.cards * VENDORS_SKELETON.picks);
    for (const id of [VENDORS_TEST_IDS.comparing, VENDORS_TEST_IDS.count, VENDORS_TEST_IDS.section, VENDORS_TEST_IDS.filters]) expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.vendor, HIDDEN)).toHaveLength(VENDORS_SKELETON.cards);
    expect(screen.getAllByTestId(VENDORS_TEST_IDS.directionsSkeleton, HIDDEN)).toHaveLength(VENDORS_SKELETON.cards);
    expect(screen.getByLabelText(VENDORS_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });

  it("says it couldn't load the vendors and tries again in place", async () => {
    setPlayer({});
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(VENDORS_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: VENDORS_MESSAGES.retry }));
    expect(await screen.findByTestId(VENDORS_TEST_IDS.pvp)).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(VENDORS_MESSAGES.loadError)).toBeNull();
  });
});
