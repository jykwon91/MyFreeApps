import { WRIT_DEAL_THRESHOLD_LABEL } from "@mygamingassistant/api-client/wow/data/professions/writs/writDealThresholds";
import { couldntLoadPricesText } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { professionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionEmptyMessage";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { WRITS_FILE } from "@mygamingassistant/api-client/wow/data/professions/writs/writsData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../src/constants/wowItems";
import { PROFESSION_TEST_IDS } from "../src/constants/wowProfessionTiers";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { WRITS_MESSAGES, WRITS_TEST_ID, WRITS_TEST_IDS } from "../src/constants/wowWrits";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { WRIT_PRICES } from "../test-support/wowWritFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/writs";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let restore = () => undefined as void;

const ALL = WRITS_FILE.writs.length;
const count = (shown: number) => professionCountText(shown, ALL);
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => /^Showing |auction house$/.test(message));
const cards = () => screen.getAllByTestId(WRITS_TEST_IDS.card);
const cardOf = (name: string) => within(screen.getByText(name).parent?.parent?.parent ?? cards()[0]);

/** Opens the page on the Alliance house with the fixture's prices, and waits for them. */
async function open(path = PAGE) {
  restore = swapArchive(memoryArchive());
  const sent = serve({ [PRICES]: ok(WRIT_PRICES), [STATE]: ok(refreshState()) });
  await renderApp(path);
  await screen.findByTestId(PRICE_TEST_IDS.credit);
  return sent;
}

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
});
afterEach(() => restore());

describe("opening the writs", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: ok(WRIT_PRICES), [STATE]: ok(refreshState()) });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Crafting writs, Each writ and its item, priced, cheapest first\./ }));
    expect(await screen.findByTestId(WRITS_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the credit line, the count, the About row and no subtitle or per-card 'Not known yet'", async () => {
    await open();
    expect(screen.getByText(/^Prices from Blizzard \(PvP · Alliance AH, US\) · updated /)).toBeTruthy();
    expect(screen.getByText(count(ALL))).toBeTruthy();
    expect(screen.getByRole("button", { name: "How writs are priced" })).toBeTruthy();
    expect(screen.queryByText(/Every Craftsman's Writ with what/)).toBeNull();
    expect(screen.queryByText(WRITS_MESSAGES.notKnown)).toBeNull();
  });

  it("lists the cheapest total first, writs with no total last", async () => {
    await open();
    const totals = screen.getAllByTestId(WRITS_TEST_IDS.total).map((total) => total.props.children as string);
    expect(totals.slice(0, 5)).toEqual(["~45s", "~70s", "~90s", "~1g 90s", "No total"]);
  });
});

describe("a card", () => {
  it("shows the writ, its tier, the item it asks for, the total in bold and the sum under it", async () => {
    await open();
    const card = within(cards()[0]);
    expect(card.getByText("Craftsman's Writ: Elixir of Ogre's Strength")).toBeTruthy();
    expect(card.getByText("Journeyman")).toBeTruthy();
    expect(card.getByText("Asks for")).toBeTruthy();
    expect(card.getByText("Elixir of Ogre Strength")).toBeTruthy();
    expect(card.getByText("~45s")).toBeTruthy();
    expect(card.getByText("Writ ~20s + item ~25s")).toBeTruthy();
  });

  it("reads its prices in words", async () => {
    await open();
    const card = within(cards()[0]);
    expect(card.getByLabelText("Total about 45 silver")).toBeTruthy();
    expect(card.getByLabelText("Writ about 20 silver plus item about 25 silver")).toBeTruthy();
  });

  it.each([
    ["Craftsman's Writ: Elixir of Ogre's Strength", "journeyman", "Journeyman"],
    ["Craftsman's Writ: Frost Protection Potion", "expert", "Expert"],
    ["Craftsman's Writ: Dreamless Sleep Potion", "artisan", "Artisan"],
  ] as const)("marks %s a deal, read with its tier's threshold", async (name, tier, label) => {
    await open();
    const spoken = `Deal, under ${WRIT_DEAL_THRESHOLD_LABEL[tier]} for ${label} writs`;
    expect(cardOf(name).getByLabelText(spoken)).toBeTruthy();
    expect(cardOf(name).getByText("Deal")).toBeTruthy();
  });

  it("marks only the deals: a total over the threshold has no Deal", async () => {
    await open();
    expect(cardOf("Craftsman's Writ: Elixir of Wisdom").queryByText("Deal")).toBeNull();
    expect(screen.getAllByTestId(WRITS_TEST_IDS.deal)).toHaveLength(3);
  });

  it("says 'No total' and 'no price' for what has none, never 0 and never a partial sum", async () => {
    await open(`${PAGE}?q=lesser mana`);
    const card = cardOf("Craftsman's Writ: Lesser Mana Potion");
    expect(card.getByText("No total")).toBeTruthy();
    expect(card.getByText("Writ ~25s + item no price")).toBeTruthy();
    expect(card.queryByText(/~25s$/)).toBeNull();
    expect(screen.queryByText(/\b0c\b/)).toBeNull();
  });

  it("says 'Unknown item' with the quest's name for a writ whose item no one matched, and no item link", async () => {
    await open(`${PAGE}?q=demonslaying`);
    const card = within(await screen.findByTestId(WRITS_TEST_IDS.unknownItem)).getByText(/Potion of Demonslaying/);
    expect(card).toBeTruthy();
    expect(within(cards()[0]).queryByText("Asks for")).toBeNull();
  });
});

describe("with no turn-in zone known (writs.json has none today)", () => {
  it("draws no turn-in line and offers no location filter, and ignores a link's ?loc=", async () => {
    await open(`${PAGE}?loc=unknown`);
    expect(screen.queryByTestId(WRITS_TEST_IDS.turnIn)).toBeNull();
    expect(screen.getByText(count(ALL))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    expect(await screen.findByRole("switch", { name: "Only deals" })).toBeTruthy();
    expect(screen.queryByText(WRITS_MESSAGES.locationLegend)).toBeNull();
  });
});

describe("the tiers", () => {
  it("are the main switch, each chip with its count, and a pick filters through the link without adding to Back", async () => {
    await open();
    expect(screen.getByRole("radio", { name: `Tier: All, ${ALL}`, checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Tier: Expert, 60" }));
    expect(screen).toHaveSearchParams({ tier: "expert" });
    expect(await screen.findByText(count(60))).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Tier: Journeyman, 45" })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("the filters and the order", () => {
  it("'Only deals' applies as set, counts on the button, shows as a chip that removes itself", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("switch", { name: "Only deals" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ deals: "1" });
    expect(await screen.findByText(count(3))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Only deals" }));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
  });

  it("sorts from a sheet, each column both ways, and the pick applies and closes", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Sort: Total (low to high)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Sort/ }));
    await fireEvent.press(await screen.findByText("Total (high to low)"));
    expect(screen).toHaveSearchParams({ dir: "desc" });
    expect(screen.getAllByTestId(WRITS_TEST_IDS.total)[0].props.children).toBe("~1g 90s");
  });
});

describe("searching", () => {
  it("starts from a link's search, keeps typing off the route, and counts what matches", async () => {
    await open(`${PAGE}?q=ogre`);
    expect(await screen.findByDisplayValue("ogre")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(WRITS_MESSAGES.searchLabel), "wisdom");
    await waitFor(() => expect(within(cards()[0]).getByText("Craftsman's Writ: Elixir of Wisdom")).toBeTruthy());
    expect(screen).toHaveSearchParams({ q: "ogre" });
  });

  it("offers Clear filters when a tier or Only deals leaves nothing, and it takes both off", async () => {
    await open(`${PAGE}?tier=journeyman&deals=1&q=wisdom`);
    expect(await screen.findByText(professionEmptyMessage("writs", "wisdom"))).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search and filters"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("names the search when nothing matches, and offers to clear only it", async () => {
    await open(`${PAGE}?q=zzzz`);
    expect(await screen.findByText(professionEmptyMessage("writs", "zzzz"))).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
  });

  it("reads nothing out when the screen opens, and the count once the typing stops", async () => {
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said()).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText(WRITS_MESSAGES.searchLabel), "wisdom");
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(count(1), { queue: true });
  });
});

describe("the house", () => {
  it("changes only ?house= when picked, never the player's faction, and reads the house out once", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: null, characterSlug: null, zoneId: null, position: null });
    const sent = await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(screen).toHaveSearchParams({ house: "horde" });
    expect(readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as { faction: string }, { faction: "none" }).faction).toBe(FACTION.alliance);
    await waitFor(() => expect(sent.some((request) => request.route === PRICES && request.params.faction === "horde")).toBe(true));
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said().filter((message) => message === "Horde auction house")).toHaveLength(1);
  });

  it("keeps the tier and sort in the link when the house changes", async () => {
    await open(`${PAGE}?tier=artisan&dir=desc`);
    await fireEvent.press(screen.getByRole("radio", { name: "Blackwater" }));
    expect(screen).toHaveSearchParams({ tier: "artisan", dir: "desc", house: "neutral" });
  });
});

describe("while the prices load", () => {
  it("shows every card at once, with a bar where each price goes, and no total yet", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: () => new Promise(() => undefined), [STATE]: () => new Promise(() => undefined) });
    await renderApp(PAGE);
    expect(await screen.findAllByTestId(WRITS_TEST_IDS.card)).not.toHaveLength(0);
    expect(within(cards()[0]).getByText("Asks for")).toBeTruthy();
    expect(within(cards()[0]).getAllByTestId(PROFESSION_TEST_IDS.priceSlot, HIDDEN)).toHaveLength(2);
    expect(screen.queryByTestId(WRITS_TEST_IDS.total)).toBeNull();
    expect(screen.queryByText(WRITS_MESSAGES.noTotal)).toBeNull();
    expect(screen.getAllByTestId(PRICE_TEST_IDS.skeleton, HIDDEN)).toHaveLength(1);
    expect(screen.getByText(count(ALL))).toBeTruthy();
  });

  it("holds 'Only deals' at a loading outline, not 'no writs match', until the prices are in", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: () => new Promise(() => undefined), [STATE]: () => new Promise(() => undefined) });
    await renderApp(`${PAGE}?deals=1`);
    expect(await screen.findAllByTestId(WRITS_TEST_IDS.card, HIDDEN)).toHaveLength(4);
    expect(screen.queryByText(professionEmptyMessage("writs", ""))).toBeNull();
    expect(screen.getAllByTestId(WRITS_TEST_IDS.count, HIDDEN)).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Tier: All" })).toBeTruthy();
    expect(screen.queryByText(/^All \(/)).toBeNull();
  });

  it("turns that outline into the deals when the prices arrive", async () => {
    await open(`${PAGE}?deals=1`);
    expect(await screen.findByText(count(3))).toBeTruthy();
    expect(screen.getAllByTestId(WRITS_TEST_IDS.deal)).toHaveLength(3);
  });
});

describe("when the prices don't load", () => {
  it("shows the writs with 'No total', a banner that says why, and a retry that loads them in place", async () => {
    restore = swapArchive(memoryArchive());
    let answer: FakeRoute = offline;
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderApp(PAGE);
    const banner = await screen.findByTestId(PRICE_TEST_IDS.failed);
    expect(within(banner).getByText(couldntLoadPricesText(WRITS_MESSAGES.withoutPrices))).toBeTruthy();
    expect(within(cards()[0]).getByText("No total")).toBeTruthy();
    expect(within(cards()[0]).getByText("Writ no price + item no price")).toBeTruthy();
    expect(screen.queryAllByTestId(PROFESSION_TEST_IDS.priceSlot, HIDDEN)).toHaveLength(0);
    answer = ok(WRIT_PRICES);
    await fireEvent.press(within(banner).getByRole("button", { name: PRICE_MESSAGES.retry }));
    expect(await screen.findAllByTestId(WRITS_TEST_IDS.total)).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId(PRICE_TEST_IDS.failed)).toBeNull());
  });
});
