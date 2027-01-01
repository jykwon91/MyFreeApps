import { lookupAuctionItems } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionLookup";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { loadItemCategories } from "@mygamingassistant/api-client/wow/lib/itemCategoriesLoader";
import { loadWowIconFile } from "@mygamingassistant/api-client/wow/data/icons/loadWowIconFile";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { PRICE_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/priceRefreshConfig";
import { auctionResultsCountText } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionResultsCountText";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { spokenPrice } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard } from "react-native";
import { AUCTION_MESSAGES, AUCTION_SKELETON_ROWS, AUCTION_TEST_ID, AUCTION_TEST_IDS } from "../src/constants/wowAuctionHouse";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS, ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { PRICE_MESSAGES, PRICE_NOTE_ANNOUNCE_DELAY_MS, PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { AUCTION_ROWS, auctionList, BY_NAME } from "../test-support/wowAuctionFixtures";
import { LATER } from "../test-support/wowPriceFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make wait or fail for one call.
jest.mock("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile", () => ({
  loadWowIconFile: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile").loadWowIconFile),
}));

jest.mock("@mygamingassistant/api-client/wow/lib/clientItemsLoader", () => ({
  loadClientItems: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader", () => ({
  loadItemCategories: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader").loadItemCategories),
}));

jest.mock("@mygamingassistant/api-client/wow/lib/auctionHouse/auctionLookup", () => ({
  lookupAuctionItems: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/auctionHouse/auctionLookup").lookupAuctionItems),
}));

const PAGE = "/wow-forever/auction-house";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const HIDDEN = { includeHiddenElements: true };
const icons = jest.mocked(loadWowIconFile);
const lookup = jest.mocked(lookupAuctionItems);
const clientItems = jest.mocked(loadClientItems);
const categories = jest.mocked(loadItemCategories);
const realClientItems = jest.requireActual<{ loadClientItems: typeof loadClientItems }>("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems;
const realCategories = jest.requireActual<{ loadItemCategories: typeof loadItemCategories }>("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader").loadItemCategories;
const realIcons = jest.requireActual<{ loadWowIconFile: typeof loadWowIconFile }>("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile").loadWowIconFile;
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const dismiss = jest.spyOn(Keyboard, "dismiss");
let restore = () => undefined as void;

const ALL = AUCTION_ROWS.length;
const count = (total: number, narrowed = false) => auctionResultsCountText(total, narrowed, null);
/** What the screen read out about its list or house: the app's other announcements are none of its business. */
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => /items?( match)?$|auction house$/.test(message));
/** What the Refresh now button read out. */
const refreshSaid = () => announce.mock.calls.map(([message]) => message).filter((message) => /newer prices|refresh again|already running/.test(message));
const names = () => screen.getAllByTestId(AUCTION_TEST_IDS.row).map((row) => within(row).getAllByText(/./)[0].props.children as string);

/** Opens the page on the Alliance house with the fixture's six items (or the rows given), without waiting for the list. */
async function launch(path: string, rows = AUCTION_ROWS) {
  restore = swapArchive(memoryArchive());
  const sent = serve({ [PRICES]: ok(auctionList(rows)), [STATE]: ok(refreshState()) });
  await renderApp(path);
  await screen.findByTestId(PRICE_TEST_IDS.credit);
  return sent;
}

/** Opens the page as `launch` does, and waits for the list. */
async function open(path = PAGE, rows = AUCTION_ROWS) {
  const sent = await launch(path, rows);
  if (rows.length > 0) await screen.findByText(/^[\d,]+ items?( match)?$/);
  return sent;
}

const saveFaction = (faction: typeof FACTION.alliance | typeof FACTION.horde) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction, classId: "warlock", level: null, characterSlug: null, zoneId: null, position: null });

beforeEach(() => {
  // The stores keep their last value in memory, so a test starts from the saved faction it names, or none.
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  dismiss.mockClear();
  icons.mockImplementation(realIcons);
  lookup.mockClear();
  clientItems.mockReset().mockImplementation(realClientItems);
  categories.mockReset().mockImplementation(realCategories);
});
afterEach(() => restore());

describe("opening the auction house", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: ok(auctionList()), [STATE]: ok(refreshState()) });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Auction house prices, What any item sells for on the auction house\./ }));
    expect(await screen.findByTestId(AUCTION_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("opens from a link with the menu underneath, with the credit line, the count, the About row and the footer, and no subtitle", async () => {
    await open();
    expect(screen.getByText(/^Prices from Blizzard \(PvP · Alliance AH, US\) · updated /)).toBeTruthy();
    expect(screen.getByRole("button", { name: "How these prices work" })).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(screen.queryByText(/Look up what any item sells for/)).toBeNull();
    expect(screen.queryByText(/addon/i)).toBeNull();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("lists every item with its market value, cheapest listing and what is on sale, most on sale first", async () => {
    await open();
    expect(names().slice(0, 3)).toEqual(["Mystery Herb", "Frayed Cloak", "Worn Shortsword"]);
    const row = within(screen.getAllByTestId(AUCTION_TEST_IDS.row)[1]);
    expect(row.getByText("50s")).toBeTruthy();
    expect(row.getByText("Cheapest 40s · 900 on sale in 120 auctions")).toBeTruthy();
  });

  it("shows an item with no cheapest listing as unknown, not free", async () => {
    await open();
    const row = within(screen.getAllByTestId(AUCTION_TEST_IDS.row)[0]);
    expect(row.getByText("Cheapest — · 5,000 on sale in 300 auctions")).toBeTruthy();
  });
});

describe("a row", () => {
  it("is one button that reads the prices in words, with the quality", async () => {
    await open();
    const spoken = `Rare Edge, Rare, Market value ${spokenPrice(1_500_000)}, Cheapest ${spokenPrice(1_250_000)}, 12 on sale in 3 auctions`;
    expect(await screen.findByRole("button", { name: spoken })).toBeTruthy();
    expect(spoken).toMatch(/150 gold/);
    expect(screen.getByRole("button", { name: /^Mystery Herb, Market value 7 silver, Cheapest unknown, / })).toBeTruthy();
  });

  it("opens the item's sheet with the price block, the keyboard put away first", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Rare Edge, / }));
    expect(dismiss).toHaveBeenCalled();
    const block = within(await screen.findByTestId(AUCTION_TEST_IDS.priceBlock));
    expect(block.getByLabelText(`Market value: ${spokenPrice(1_500_000)}`)).toBeTruthy();
    expect(block.getByLabelText(`Cheapest: ${spokenPrice(1_250_000)}`)).toBeTruthy();
    expect(block.getByLabelText("On sale: 12 on sale in 3 auctions")).toBeTruthy();
    expect(block.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(screen.getByText("Close")).toBeTruthy();
  });

  it("opens the sheet of an item the game files have no tooltip for, without a link to a page that isn't there", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Mystery Herb, / }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.priceBlock)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId(ITEM_SHEET_TEST_IDS.skeleton, HIDDEN)).toBeNull());
    expect(screen.queryByRole("button", { name: "See how to get it" })).toBeNull();
  });
});

describe("an item sheet left open while the prices are read again", () => {
  it("says the item is no longer on sale when the new set doesn't have it, instead of showing its old figures", async () => {
    restore = swapArchive(memoryArchive());
    let answer = auctionList();
    serve({ [PRICES]: () => ({ status: 200, data: answer }), [STATE]: ok(refreshState()) });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    await fireEvent.press(screen.getByRole("button", { name: /^Mystery Herb, / }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.priceBlock)).toBeTruthy();
    answer = auctionList(AUCTION_ROWS.filter((row) => row[0] !== BY_NAME["Mystery Herb"]), "alliance", LATER);
    await act(async () => screen.getByTestId(AUCTION_TEST_ID).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(AUCTION_MESSAGES.noLongerOnSale)).toBeTruthy();
    expect(screen.queryByTestId(AUCTION_TEST_IDS.priceBlock)).toBeNull();
  });
});

describe("the house", () => {
  it("is the player's own faction until a link says otherwise, and a link's Blackwater shows the neutral house", async () => {
    const sent = await open(`${PAGE}?house=neutral`);
    expect(sent.find((request) => request.route === PRICES)?.params).toMatchObject({ faction: "neutral" });
    expect(screen.getByRole("radio", { name: "Blackwater", checked: true })).toBeTruthy();
  });

  it("is the player's saved faction when the link has no house", async () => {
    saveFaction(FACTION.horde);
    const sent = await open();
    expect(sent.find((request) => request.route === PRICES)?.params).toMatchObject({ faction: "horde" });
    expect(screen.getByRole("radio", { name: "Horde", checked: true })).toBeTruthy();
  });

  it("changes only ?house= when picked, never the player's faction, and never adds to Back", async () => {
    saveFaction(FACTION.alliance);
    const sent = await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(screen).toHaveSearchParams({ house: "horde" });
    expect(readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as { faction: string }, { faction: "none" }).faction).toBe(FACTION.alliance);
    await waitFor(() => expect(sent.some((request) => request.route === PRICES && request.params.faction === "horde")).toBe(true));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("holds the list at its loading outline while the other house loads, and reads the house out once, never on open", async () => {
    restore = swapArchive(memoryArchive());
    let arrive: () => void = () => undefined;
    serve({
      [PRICES]: (_body, params) =>
        params.faction === "horde" ? new Promise((resolve) => (arrive = () => resolve({ status: 200, data: auctionList(AUCTION_ROWS.slice(0, 2), "horde") }))) : { status: 200, data: auctionList() },
      [STATE]: ok(refreshState()),
    });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said()).toEqual([]);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    expect(screen.queryByText("Mystery Herb")).toBeNull();
    await act(async () => arrive());
    expect(await screen.findByText(count(2))).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said().filter((message) => message === "Horde auction house")).toHaveLength(1);
  });
});

describe("while the prices load", () => {
  it("draws the same pieces as the loaded screen: the controls live, and eight rows", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: () => new Promise(() => undefined), [STATE]: () => new Promise(() => undefined) });
    await renderApp(PAGE);
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    for (const id of [AUCTION_TEST_IDS.houseSwitch, AUCTION_TEST_IDS.search, AUCTION_TEST_IDS.filterBar, AUCTION_TEST_IDS.count, PRICE_TEST_IDS.skeleton, PRICE_TEST_IDS.refreshSkeleton]) {
      expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
  });

  it("says it couldn't load when nothing is saved, keeps the controls, and loads when tried again", async () => {
    restore = swapArchive(memoryArchive());
    let answer: FakeRoute = offline;
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderApp(PAGE);
    expect(await screen.findByText(AUCTION_MESSAGES.pricesError)).toBeTruthy();
    expect(screen.getByTestId(AUCTION_TEST_IDS.houseSwitch)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    answer = ok(auctionList());
    expect(screen.getAllByRole("button", { name: AUCTION_MESSAGES.retry })).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: AUCTION_MESSAGES.retry }));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
  });

  it("says the house has no prices yet, not that nothing matches", async () => {
    await open(PAGE, []);
    expect(await screen.findByText("No PvP · Alliance auction prices yet.")).toBeTruthy();
    expect(screen.queryByText(/match/)).toBeNull();
  });

  it("offers no Clear filters when the house has no prices, since clearing cannot help", async () => {
    await open(`${PAGE}?quality=epic`, []);
    expect(await screen.findByText("No PvP · Alliance auction prices yet.")).toBeTruthy();
    expect(screen.queryByText("Clear filters")).toBeNull();
  });
});

describe("offline with saved prices", () => {
  it("shows the whole saved list with the banner, and no Refresh now", async () => {
    restore = swapArchive(memoryArchive({ alliance: auctionList() }));
    serve({ [PRICES]: offline, [STATE]: offline });
    await renderApp(PAGE);
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(await screen.findByText(/These are the ones saved on this phone\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PRICE_REFRESH_COPY.button })).toBeNull();
    expect(screen.queryByText(AUCTION_MESSAGES.pricesError)).toBeNull();
  });
});

describe("searching", () => {
  it("starts from a link's search, keeps typing off the route, and counts what matches", async () => {
    await open(`${PAGE}?q=sword`);
    expect(await screen.findByDisplayValue("sword")).toBeTruthy();
    expect(names()).toEqual(["Worn Shortsword"]);
    await fireEvent.changeText(screen.getByLabelText("Search items"), "herb");
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: "sword" });
  });

  it("finds an item by its id", async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText("Search items"), String(BY_NAME["Epic Maul"]));
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Epic Maul"]);
  });

  it("reads nothing out when the screen opens, and the count once the typing stops", async () => {
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said()).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText("Search items"), "cloak");
    expect(said()).toEqual([]);
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(count(1, true), { queue: true });
  });

  it("names the search when nothing matches, and offers to clear only it", async () => {
    await open(`${PAGE}?q=zzzz`);
    expect(await screen.findByText('No items match "zzzz".')).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
  });
});

describe("the filters", () => {
  it("apply as picked, count on the button, show as chips that remove themselves, and never add to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    expect(dismiss).toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Quality: Epic" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Units on sale: 10+" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ quality: "epic", qty: "10" });
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();
    expect(await screen.findByText(/No items match these filters: Quality: Epic; On sale: 10\+ units\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: On sale: 10+ units" }));
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Epic Maul"]);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("counts the same chips on the button as it shows under it, for a link full of filters", async () => {
    await open(`${PAGE}?quality=rare,epic&min=1&max=50&qty=10&listings=5&sort=low`, AUCTION_ROWS);
    const chips = within(screen.getByTestId("active-filters")).getAllByRole("button");
    expect(chips).toHaveLength(4);
    expect(screen.getByRole("button", { name: `Filters (${chips.length})` })).toBeTruthy();
  });

  it("takes a price range in gold with decimals, applied when the field is left, and refuses text outside it", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const from = await screen.findByLabelText(/^From gold/);
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, "1");
    expect(screen).toHaveSearchParams({});
    await fireEvent.changeText(from, "12.5");
    expect(screen).toHaveSearchParams({});
    await fireEvent(from, "blur");
    expect(screen).toHaveSearchParams({ min: "12.5" });
    expect(from.props.keyboardType).toBe("decimal-pad");
    const to = screen.getByLabelText(/^To gold/);
    await fireEvent(to, "focus");
    await fireEvent.changeText(to, "100000");
    expect(await screen.findByText(/with up to 4 decimal places/)).toBeTruthy();
    await fireEvent(to, "blur");
    expect(screen).toHaveSearchParams({ min: "12.5" });
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen).toHaveSearchParams({});
    expect(screen.getByLabelText(/^To gold/).props.value).toBe("");
  });

  it("reads a backwards price range low to high", async () => {
    await open(`${PAGE}?min=100&max=2`);
    expect(await screen.findByText(count(2, true))).toBeTruthy();
    expect(names().sort()).toEqual(["Notched Blade", "Worn Shortsword"]);
    expect(screen.getByRole("button", { name: "Remove filter: Price: 2g to 100g" })).toBeTruthy();
  });

  it("clears only the filters from the empty list when no search is set, keeping the sort", async () => {
    await open(`${PAGE}?quality=epic&qty=10&sort=low`);
    expect(await screen.findByText(/No items match these filters: Quality: Epic; On sale: 10\+ units\./)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear filters"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).toHaveSearchParams({ sort: "low" });
  });

  it("refuses a gold amount typed with a thousands comma instead of reading it as 1", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const from = await screen.findByLabelText(/^From gold/);
    await fireEvent.changeText(from, "1,000");
    await fireEvent(from, "blur");
    expect(screen).toHaveSearchParams({});
  });

  it("clears the filters and the search together when both are set and nothing matches", async () => {
    await open(`${PAGE}?q=zzzz&quality=epic`);
    expect(await screen.findByText(/No items match "zzzz" with these filters: Quality: Epic\./)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search and filters"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });
});

describe("the parts of a link the phone doesn't have", () => {
  const LINK = `${PAGE}?csort=market&cdir=asc&prof=tailoring&recipe=1`;

  it("never sort, filter, show as chips or count on the button", async () => {
    await open(LINK);
    expect(names()).toHaveLength(ALL);
    expect(screen.getByText(count(ALL))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByTestId("active-filters")).toBeNull();
  });

  it("keep the list in the page's own order, not the column sort the link asked for", async () => {
    await open(`${PAGE}?csort=item&cdir=asc`);
    expect(names().slice(0, 2)).toEqual(["Mystery Herb", "Frayed Cloak"]);
  });
});

/** Gear in the fixture: a one-hand sword (level 5), gloves (level 23) and a two-hand sword (level 52). */
const CONSUMABLE_ID = 118;
const GOGGLES_ID = 10_499;
const WITH_GOGGLES = [...AUCTION_ROWS, [GOGGLES_ID, 400_000, 350_000, 8, 4, "Bright-Eye Goggles"]] as typeof AUCTION_ROWS;
const WITH_POTION = [...AUCTION_ROWS, [CONSUMABLE_ID, 60, 50, 700, 40, "Minor Healing Potion"]] as typeof AUCTION_ROWS;

async function openFilters(path: string, rows = AUCTION_ROWS) {
  await open(path, rows);
  await fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));
  return screen.findByRole("button", { name: "Done" });
}

describe("the category filter", () => {
  it("is on the sheet, applies as picked, and keeps only what the game files the item under", async () => {
    await openFilters(PAGE, WITH_POTION);
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Category: Consumable" }));
    expect(screen).toHaveSearchParams({ cat: "consumable" });
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Minor Healing Potion"]);
  });

  it("holds a loading outline of chips while the categories load, then names the subclasses the game does", async () => {
    let arrive: () => void = () => undefined;
    categories.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realCategories()))));
    await openFilters(PAGE, WITH_POTION);
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Category: Consumable" }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.categorySkeleton, HIDDEN)).toBeTruthy();
    await act(async () => arrive());
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Kind of consumable: Potions" }));
    expect(screen).toHaveSearchParams({ cat: "consumable", sub: "1" });
    expect(screen.queryByTestId(AUCTION_TEST_IDS.categorySkeleton, HIDDEN)).toBeNull();
  });

  it("says it couldn't load the categories, in place, and tries again", async () => {
    categories.mockRejectedValueOnce(new Error("no file"));
    await launch(`${PAGE}?cat=consumable`, WITH_POTION);
    expect(await screen.findByText("Couldn't load the item categories.")).toBeTruthy();
    expect(screen.queryByText("Minor Healing Potion")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Filters (1)" }));
    expect(await screen.findAllByText("Couldn't load the item categories.")).toHaveLength(2);
    await fireEvent.press(screen.getAllByRole("button", { name: AUCTION_MESSAGES.retry, busy: false })[0]);
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Minor Healing Potion"]);
  });

  it("drops the subclass when another category is picked, and reads a subclass the category lacks as all of it", async () => {
    await openFilters(`${PAGE}?cat=consumable&sub=1`, WITH_POTION);
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Category: Trade Goods" }));
    expect(screen).toHaveSearchParams({ cat: "trade-goods" });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Category: Trade Goods" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Category: Consumable" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Kind of consumable: Potions" }));
    expect(screen).toHaveSearchParams({ cat: "consumable", sub: "1" });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Kind of consumable: All consumable" }));
    expect(screen).toHaveSearchParams({ cat: "consumable" });
  });

  it("treats a subclass the category doesn't have as all of the category", async () => {
    await openFilters(`${PAGE}?cat=consumable&sub=98`, WITH_POTION);
    expect(await screen.findByRole("checkbox", { name: "Kind of consumable: All consumable", checked: true })).toBeTruthy();
  });

  it("points a Gear pick at the gear filters, which have no subclasses", async () => {
    await openFilters(`${PAGE}?cat=gear`);
    expect(await screen.findByText(/Narrow gear down by slot/)).toBeTruthy();
    expect(screen.queryByTestId(AUCTION_TEST_IDS.categorySkeleton, HIDDEN)).toBeNull();
  });
});

describe("the gear filters", () => {
  it("fold shut with no item list asked for, and open to a loading outline, then the slot, type and level", async () => {
    let arrive: () => void = () => undefined;
    clientItems.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realClientItems()))));
    await openFilters(PAGE);
    expect(clientItems).not.toHaveBeenCalled();
    expect(categories).not.toHaveBeenCalled();
    expect(screen.queryByTestId(AUCTION_TEST_IDS.gearSkeleton, HIDDEN)).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Slot: Hands" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Gear filters" }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.gearSkeleton, HIDDEN)).toBeTruthy();
    await act(async () => arrive());
    expect(await screen.findByRole("checkbox", { name: "Slot: Hands" })).toBeTruthy();
    expect(screen.queryByTestId(AUCTION_TEST_IDS.gearSkeleton, HIDDEN)).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Armor or weapon type: Leather" })).toBeTruthy();
    expect(screen.getByTestId(AUCTION_TEST_IDS.levelFields)).toBeTruthy();
  });

  it("keep only the slot, type and level asked for, each a chip that removes itself", async () => {
    await openFilters(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "Gear filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Slot: Hands" }));
    expect(screen).toHaveSearchParams({ slot: "hands" });
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Rare Edge"]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Slot: Hands" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Armor or weapon type: Sword" }));
    expect(screen).toHaveSearchParams({ type: "Sword" });
    expect(await screen.findByText(count(2, true))).toBeTruthy();
    const from = screen.getByLabelText(/^From level/);
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, "10");
    await fireEvent(from, "blur");
    expect(screen).toHaveSearchParams({ type: "Sword", lvl: "10-" });
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Epic Maul"]);
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Level: at least 10" }));
    expect(await screen.findByText(count(2, true))).toBeTruthy();
  });

  it("start the item list on their own from a link, holding the outline until it is in, never an unfiltered list", async () => {
    let arrive: () => void = () => undefined;
    clientItems.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realClientItems()))));
    await launch(`${PAGE}?slot=hands`);
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    expect(screen.queryByText("Mystery Herb")).toBeNull();
    await act(async () => arrive());
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Rare Edge"]);
  });

  it("say it couldn't load the item list, with a retry in place that works, and keep the controls", async () => {
    clientItems.mockRejectedValueOnce(new Error("no file"));
    await launch(`${PAGE}?slot=hands`);
    expect(await screen.findByText("Couldn't load the gear list.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: AUCTION_MESSAGES.retry, busy: false }));
    expect(await screen.findByText(count(1, true))).toBeTruthy();
  });

  it("say it couldn't load the item list inside the open group too", async () => {
    clientItems.mockRejectedValueOnce(new Error("no file"));
    await openFilters(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "Gear filters" }));
    expect(await screen.findByText("Couldn't load the gear list.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: AUCTION_MESSAGES.retry, busy: false }));
    expect(await screen.findByRole("checkbox", { name: "Slot: Hands" })).toBeTruthy();
  });

  it("start open when a link has a gear filter, with the chosen chip showing, and shut when it hasn't", async () => {
    await openFilters(`${PAGE}?slot=hands`);
    expect(await screen.findByRole("checkbox", { name: "Slot: Hands", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Slot: Hands" }));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
  });

  it("show a failed item list inside the sheet as well as under it, for a link that starts them open", async () => {
    clientItems.mockRejectedValueOnce(new Error("no file"));
    await launch(`${PAGE}?slot=hands`);
    expect(await screen.findByText("Couldn't load the gear list.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Filters (1)" }));
    expect(await screen.findAllByText("Couldn't load the gear list.")).toHaveLength(2);
  });

  it("take a type off by pressing it again", async () => {
    await openFilters(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "Gear filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Armor or weapon type: Sword" }));
    expect(screen).toHaveSearchParams({ type: "Sword" });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Armor or weapon type: Sword" }));
    expect(screen).toHaveSearchParams({});
  });

  it("are dropped by Clear, with a level typed and not applied", async () => {
    await openFilters(`${PAGE}?slot=hands&type=Leather&lvl=5-30&cat=gear&sort=low`);
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen).toHaveSearchParams({ sort: "low" });
  });
});

describe("gear for a class, and its top picks", () => {
  it("shows a loading outline of chips under the rank chips while the picks load, then nothing", async () => {
    let arrive: () => void = () => undefined;
    clientItems.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realClientItems()))));
    await launch(`${PAGE}?bis=any&bisLvl=23&class=warrior`);
    await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.picksSkeleton, HIDDEN)).toBeTruthy();
    await act(async () => arrive());
    await waitFor(() => expect(screen.queryByTestId(AUCTION_TEST_IDS.picksSkeleton, HIDDEN)).toBeNull());
  });

  it("shows a loading outline too when a class pick starts the item list, and none when nothing was asked of it", async () => {
    await openFilters(PAGE);
    expect(screen.queryByTestId(AUCTION_TEST_IDS.picksSkeleton, HIDDEN)).toBeNull();
    let arrive: () => void = () => undefined;
    clientItems.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realClientItems()))));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Gear for: Mage" }));
    expect(await screen.findByTestId(AUCTION_TEST_IDS.picksSkeleton, HIDDEN)).toBeTruthy();
    await act(async () => arrive());
    await waitFor(() => expect(screen.queryByTestId(AUCTION_TEST_IDS.picksSkeleton, HIDDEN)).toBeNull());
  });

  it("says in the sheet when the item list a class pick needs can't load, with a retry that works", async () => {
    clientItems.mockRejectedValueOnce(new Error("no file"));
    await openFilters(PAGE);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Gear for: Mage" }));
    expect(await screen.findAllByText("Couldn't load the gear list.")).toHaveLength(2);
    await fireEvent.press(screen.getAllByRole("button", { name: AUCTION_MESSAGES.retry, busy: false })[1]);
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(screen.queryByText("Couldn't load the gear list.")).toBeNull();
  });

  it("keeps only what the class can equip when one is picked, and Any class puts it back", async () => {
    await openFilters(`${PAGE}?cat=gear`);
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Gear for: Mage" }));
    expect(screen).toHaveSearchParams({ cat: "gear", class: "mage" });
    expect(await screen.findByRole("button", { name: "Remove filter: Usable by Mage" })).toBeTruthy();
    expect(names()).toEqual(["Notched Blade"]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Gear for: Mage" }));
    expect(screen).toHaveSearchParams({ cat: "gear" });
  });

  it("turns the top picks on from a level, picked for that level and class, and Off clears the level too", async () => {
    await openFilters(PAGE);
    const level = await screen.findByLabelText(/^Level/);
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "5");
    expect(screen).toHaveSearchParams({});
    await fireEvent(level, "blur");
    expect(screen).toHaveSearchParams({ bis: "any", bisLvl: "5" });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Top picks for level 5 Warlock: Off" }));
    expect(screen).toHaveSearchParams({});
  });

  it("says the best in slot at the top level and the top picks below it", async () => {
    await openFilters(PAGE);
    expect(await screen.findByRole("checkbox", { name: "Best in slot (BiS) for Warlock: #1" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Best in slot (BiS) for Warlock: #1" }));
    expect(screen).toHaveSearchParams({ bis: "1" });
  });

  it("marks the player's own class when a link asks for what they can use, and picking another replaces that", async () => {
    await openFilters(`${PAGE}?usable=1`);
    expect(await screen.findByRole("checkbox", { name: "Gear for: Warlock", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Gear for: Mage" }));
    expect(screen).toHaveSearchParams({ class: "mage" });
  });

  it("keeps the rank chosen when a level is typed, and takes the level off when the box is emptied", async () => {
    await openFilters(`${PAGE}?bis=1`);
    const level = await screen.findByLabelText(/^Level/);
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "5");
    await fireEvent(level, "blur");
    expect(screen).toHaveSearchParams({ bis: "1", bisLvl: "5" });
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "");
    await fireEvent(level, "blur");
    expect(screen).toHaveSearchParams({ bis: "1" });
  });

  it("turns the picks off by pressing the rank that is on", async () => {
    await openFilters(`${PAGE}?bis=2&bisLvl=23`);
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Top picks for level 23 Warlock: #2" }));
    expect(screen).toHaveSearchParams({});
  });

  it("drops a level typed and not applied, in either group, when Clear is pressed", async () => {
    await openFilters(`${PAGE}?slot=hands`);
    const from = await screen.findByLabelText(/^From level/);
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, "3");
    const picks = screen.getByLabelText(/^Level/);
    await fireEvent(picks, "focus");
    await fireEvent.changeText(picks, "7");
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText(/^From level/).props.value).toBe("");
    expect(screen.getByLabelText(/^Level/).props.value).toBe("");
  });

  it("refuses a level outside 1 to 60 and applies nothing", async () => {
    await openFilters(PAGE);
    const level = await screen.findByLabelText(/^Level/);
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "61");
    await fireEvent(level, "blur");
    expect(screen).toHaveSearchParams({});
  });

  it("tags each pick on the list with its rank, slot and what it needs, read out with the row, and shows only the picks", async () => {
    await open(`${PAGE}?bis=any&bisLvl=23&class=warrior`, WITH_GOGGLES);
    expect(await screen.findByText(count(2, true))).toBeTruthy();
    expect(names().sort()).toEqual(["Bright-Eye Goggles", "Rare Edge"]);
    const hands = within(screen.getByRole("button", { name: /^Rare Edge, / }));
    expect(hands.getByText("#1 Hands")).toBeTruthy();
    expect(hands.queryByText(/^Needs /)).toBeNull();
    const goggles = within(screen.getByRole("button", { name: /^Bright-Eye Goggles, / }));
    expect(goggles.getByText("#1 Head")).toBeTruthy();
    expect(goggles.getByText("Needs Engineering 175")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Rare Edge, .*, #1 Hands$/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Bright-Eye Goggles, .*, #1 Head, Needs Engineering 175$/ })).toBeTruthy();
  });

  it("shows no tag on a list the picks aren't on for", async () => {
    await open(`${PAGE}?class=warrior`, WITH_GOGGLES);
    expect(screen.queryAllByTestId(AUCTION_TEST_IDS.bisBadge)).toHaveLength(0);
  });

  it("holds the outline while the picks are worked out, then shows them", async () => {
    let arrive: () => void = () => undefined;
    clientItems.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realClientItems()))));
    await launch(`${PAGE}?bis=any&bisLvl=23&class=warrior`);
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    expect(screen.queryByText("Mystery Herb")).toBeNull();
    await act(async () => arrive());
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Rare Edge"]);
  });

  it("says it couldn't load the gear the picks come from, with a retry that works", async () => {
    clientItems.mockRejectedValueOnce(new Error("no file"));
    await launch(`${PAGE}?bis=any&bisLvl=23&class=warrior`);
    expect(await screen.findByText("Couldn't load the gear list.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: AUCTION_MESSAGES.retry, busy: false }));
    expect(await screen.findByText(count(1, true))).toBeTruthy();
  });

  it("names the picks' level and class in the chip, which removes the level too", async () => {
    await open(`${PAGE}?bis=1&bisLvl=23&class=warrior`);
    await fireEvent.press(await screen.findByRole("button", { name: /^Remove filter: #1 pick for level 23 Warrior/ }));
    expect(screen).toHaveSearchParams({ class: "warrior" });
  });
});

describe("the work the list does", () => {
  it("looks the items up once for what is shown, not again for an open sheet or an opened item", async () => {
    await open();
    lookup.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await screen.findByRole("button", { name: "Done" });
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(screen.getByRole("button", { name: /^Rare Edge, / }));
    await screen.findByTestId(AUCTION_TEST_IDS.priceBlock);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("does not look the items up again when the gear data it already holds is shown in a sheet", async () => {
    await open(`${PAGE}?slot=hands`);
    lookup.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: "Filters (1)" }));
    await screen.findByRole("checkbox", { name: "Slot: Hands", checked: true });
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("the order", () => {
  it("is picked in a sheet that applies and closes, without adding to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Sort: Most on sale" }));
    expect(dismiss).toHaveBeenCalled();
    await fireEvent.press(await screen.findByText("Price high to low"));
    expect(screen).toHaveSearchParams({ sort: "high" });
    expect(names().slice(0, 2)).toEqual(["Epic Maul", "Rare Edge"]);
    expect(screen.getByRole("button", { name: "Sort: Price high to low" })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("offers all seven orders", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Sort: Most on sale" }));
    for (const label of ["Most on sale", "Most listings", "Price high to low", "Price low to high", "Biggest gap", "Highest quality", "Name"]) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
  });
});

describe("quality, which lives in the icon map", () => {
  it("holds the loading outline while the map loads, never an unfiltered list, then filters", async () => {
    let arrive: () => void = () => undefined;
    icons.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realIcons()))));
    await launch(`${PAGE}?quality=epic`);
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    expect(screen.queryByText("Mystery Herb")).toBeNull();
    await act(async () => arrive());
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(names()).toEqual(["Epic Maul"]);
  });

  it("holds the outline for the quality sort too, then orders the rarest first", async () => {
    let arrive: () => void = () => undefined;
    icons.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(realIcons()))));
    await launch(`${PAGE}?sort=quality`);
    expect(await screen.findAllByTestId(AUCTION_TEST_IDS.row, HIDDEN)).toHaveLength(AUCTION_SKELETON_ROWS);
    await act(async () => arrive());
    await screen.findByText(count(ALL));
    expect(names().slice(0, 2)).toEqual(["Epic Maul", "Rare Edge"]);
  });

  it("does not wait for the map when neither is on", async () => {
    icons.mockReturnValue(new Promise(() => undefined));
    await open();
    expect(names()).toHaveLength(ALL);
  });

  it("says it couldn't load the qualities, with a retry in place that works", async () => {
    icons.mockRejectedValueOnce(new Error("no file"));
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: ok(auctionList()), [STATE]: ok(refreshState()) });
    await renderApp(`${PAGE}?quality=epic`);
    expect(await screen.findByText(AUCTION_MESSAGES.qualitiesError)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: AUCTION_MESSAGES.retry, busy: false }));
    expect(await screen.findByText(count(1, true))).toBeTruthy();
    expect(icons.mock.calls.length).toBeGreaterThan(1);
  });
});

describe("pull to refresh", () => {
  it("reads the house again past the cache and shows the new set", async () => {
    restore = swapArchive(memoryArchive());
    let answer = auctionList();
    const sent = serve({ [PRICES]: () => ({ status: 200, data: answer }), [STATE]: ok(refreshState()) });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    answer = auctionList(AUCTION_ROWS.slice(0, 2), "alliance", LATER);
    const list = screen.getByTestId(AUCTION_TEST_ID);
    await act(async () => list.props.refreshControl.props.onRefresh());
    expect(await screen.findByText(count(2))).toBeTruthy();
    expect(sent.filter((request) => request.route === PRICES)).toHaveLength(2);
  });

  it("says so in a toast when the read fails, and keeps the list", async () => {
    restore = swapArchive(memoryArchive());
    let answer: FakeRoute = ok(auctionList());
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: ok(refreshState()) });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    answer = offline;
    await act(async () => screen.getByTestId(AUCTION_TEST_ID).props.refreshControl.props.onRefresh());
    expect(await screen.findByRole("alert", { name: PRICE_MESSAGES.pullFailed })).toBeTruthy();
    expect(names()).toHaveLength(ALL);
  });
});

describe("Refresh now", () => {
  it("is on the screen, shows its toast through the bridge, and the new prices replace the list", async () => {
    restore = swapArchive(memoryArchive());
    let state = refreshState();
    let answer = auctionList();
    serve({
      [PRICES]: () => ({ status: 200, data: answer }),
      [STATE]: () => ({ status: 200, data: state }),
      "POST /wow/prices/refresh": () => {
        state = refreshState({ source_updated_at: LATER, fetched_at: LATER });
        answer = auctionList(AUCTION_ROWS.slice(0, 3), "alliance", LATER);
        return { status: 200, data: { status: "started", retry_after_seconds: 600 } };
      },
    });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    await fireEvent.press(await screen.findByRole("button", { name: PRICE_REFRESH_COPY.button }));
    expect(await screen.findByRole("alert", { name: PRICE_REFRESH_COPY.success })).toBeTruthy();
    expect(await screen.findByText(count(3))).toBeTruthy();
  });

  it("announces nothing for a cooldown already running when the screen opens", async () => {
    restore = swapArchive(memoryArchive());
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    serve({ [PRICES]: ok(auctionList()), [STATE]: ok(refreshState({ refresh_available_at: soon })) });
    await renderApp(PAGE);
    await screen.findByText(/Refreshed recently/);
    expect(refreshSaid()).toEqual([]);
  });

  it("says once, after a press, that Blizzard has nothing newer", async () => {
    restore = swapArchive(memoryArchive());
    let state = refreshState();
    serve({
      [PRICES]: ok(auctionList()),
      [STATE]: () => ({ status: 200, data: state }),
      "POST /wow/prices/refresh": () => {
        state = refreshState({ fetched_at: LATER, refresh_available_at: new Date(Date.now() + 10 * 60_000).toISOString() });
        return { status: 200, data: { status: "started", retry_after_seconds: 600 } };
      },
    });
    await renderApp(PAGE);
    await screen.findByText(count(ALL));
    announce.mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: PRICE_REFRESH_COPY.button }));
    await screen.findByText(/hasn't published newer prices/);
    await act(async () => jest.advanceTimersByTimeAsync(PRICE_NOTE_ANNOUNCE_DELAY_MS * 2));
    expect(refreshSaid()).toHaveLength(1);
    expect(refreshSaid()[0]).toMatch(/hasn't published newer prices/);
  });

  it("waits out the server's cooldown, saying how long", async () => {
    restore = swapArchive(memoryArchive());
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    serve({ [PRICES]: ok(auctionList()), [STATE]: ok(refreshState({ refresh_available_at: soon })) });
    await renderApp(PAGE);
    expect(await screen.findByText(/Refreshed recently — you can refresh again in \d minutes?\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: PRICE_REFRESH_COPY.button })).toBeDisabled();
  });
});
