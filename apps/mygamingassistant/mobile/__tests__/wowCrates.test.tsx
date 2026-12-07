import { CRATE_CHEAPEST_LABEL, CRATE_NO_PER_REWARD, CRATE_NO_TOTAL } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesCopy";
import { CRATES_FILE } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesData";
import { couldntLoadPricesText } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { professionEmptyMessage } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionEmptyMessage";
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
import { CRATES_MESSAGES, CRATES_TEST_ID, CRATES_TEST_IDS } from "../src/constants/wowCrates";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { CRATE_PRICES } from "../test-support/wowCrateFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/crates";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let restore = () => undefined as void;

const ALL = CRATES_FILE.crates.length;
const count = (shown: number) => professionCountText(shown, ALL);
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => /^Showing |auction house$/.test(message));
const cards = () => screen.getAllByTestId(CRATES_TEST_IDS.card);
const cardOf = (name: string) => {
  const card = cards().find((each) => within(each).queryByText(name) !== null);
  if (!card) throw new Error(`no card for ${name}`);
  return within(card);
};

/** Opens the page on the Alliance house with the fixture's prices, and waits for them. */
async function open(path = PAGE) {
  restore = swapArchive(memoryArchive());
  const sent = serve({ [PRICES]: ok(CRATE_PRICES), [STATE]: ok(refreshState()) });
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

describe("opening the crates", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: ok(CRATE_PRICES), [STATE]: ok(refreshState()) });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Waylaid crates, Each crate's cheapest fill and cost per reward\./ }));
    expect(await screen.findByTestId(CRATES_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the credit line, the count and the About row, with no Filters button and no subtitle", async () => {
    await open();
    expect(screen.getByText(/^Prices from Blizzard \(PvP · Alliance AH, US\) · updated /)).toBeTruthy();
    expect(screen.getByText(count(ALL))).toBeTruthy();
    expect(screen.getByRole("button", { name: "How crates are priced" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Filters/ })).toBeNull();
    expect(screen.queryByText(/Every Waylaid Crate with what/)).toBeNull();
  });

  it("orders by cost per reward, low to high, with a profit first and every crate without a price last", async () => {
    await open();
    const perReward = screen.getAllByTestId(CRATES_TEST_IDS.perReward).map((node) => node.props.children as string);
    expect(perReward.slice(0, 4)).toEqual(["~40c profit per reward", "~2s per reward", "~9s per reward", "~13s 50c per reward"]);
    const none = screen.getAllByText(CRATE_NO_PER_REWARD);
    expect(none).toHaveLength(ALL - 4);
    expect(screen.getByRole("button", { name: "Sort: Per reward (low to high)" })).toBeTruthy();
  });
});

describe("a card", () => {
  it("names the crate without 'Waylaid Crate:', and the link's label reads the full name", async () => {
    await open();
    const card = within(cards()[1]);
    expect(card.getByText("Apprentice Herbs")).toBeTruthy();
    expect(card.queryByText(/Waylaid Crate/)).toBeNull();
    expect(card.getByRole("button", { name: /^Waylaid Crate: Apprentice Herbs/ })).toBeTruthy();
  });

  it("shows the tier, the cost per reward in bold, the total for the rewards and the refund in the sum", async () => {
    await open();
    const card = cardOf("Apprentice Herbs");
    expect(card.getByText("Apprentice")).toBeTruthy();
    expect(card.getByTestId(CRATES_TEST_IDS.perReward).props.style).toEqual(expect.objectContaining({ fontWeight: "700" }));
    expect(card.getByText("~2s per reward")).toBeTruthy();
    expect(card.getByText("Total: ~10s for 5 rewards")).toBeTruthy();
    expect(card.getByText("Cheapest bundle: 20 × Peacebloom ~5s")).toBeTruthy();
    expect(card.getByText("Crate ~10s + bundle ~5s − refund 5s")).toBeTruthy();
  });

  it("counts an uncommon crate's rewards, and reads its prices in words", async () => {
    await open();
    const card = cardOf("Journeyman Ingots");
    expect(card.getByText("Total: ~2g 70s for 20 rewards")).toBeTruthy();
    expect(card.getByLabelText("Cheapest bundle: 20 Iron Bar, about 80 silver")).toBeTruthy();
    expect(card.getByLabelText("Crate about 2 gold, plus bundle about 80 silver, minus refund 10 silver")).toBeTruthy();
    expect(card.getByText("Crate ~2g + bundle ~80s − refund 10s")).toBeTruthy();
  });

  it("words a profit through the shared formatter, never a negative price", async () => {
    await open();
    const card = cardOf("Apprentice Textiles");
    expect(card.getByText("Total: ~2s profit for 5 rewards")).toBeTruthy();
    expect(card.getByText("~40c profit per reward")).toBeTruthy();
    expect(screen.queryByText(/~-/)).toBeNull();
  });

  it("says 'No total' when the crate has a price and no bundle does, and again when a bundle has one and the crate doesn't", async () => {
    await open();
    const partial = cardOf("Apprentice Curiosities");
    expect(partial.getByText(CRATE_NO_TOTAL)).toBeTruthy();
    expect(partial.getByText(CRATE_NO_PER_REWARD)).toBeTruthy();
    expect(partial.getByText("Cheapest bundle: no price")).toBeTruthy();
    expect(partial.getByText("Crate ~8s + bundle no price − refund 5s")).toBeTruthy();
    const other = cardOf("Journeyman Herbs");
    expect(other.getByText(CRATE_NO_TOTAL)).toBeTruthy();
    expect(other.getByText("Cheapest bundle: 10 × Stranglekelp ~10s")).toBeTruthy();
    expect(other.getByText("Crate no price + bundle ~10s − refund 10s")).toBeTruthy();
    expect(screen.queryByText(/\b0c\b/)).toBeNull();
  });
});

describe("the About row", () => {
  it("lists the refunds with 'or' before the last, and the rewards once for each quality", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "How crates are priced" }));
    expect(await screen.findByText(/pays back 5s \(Apprentice\), 10s \(Journeyman\), 15s \(Expert\) or 20s \(Artisan\)/)).toBeTruthy();
    expect(screen.getByText(/pays 5, 10, 15 or 20 rewards at Apprentice, Journeyman, Expert or Artisan; an uncommon crate pays 10, 20, 30 or 40\./)).toBeTruthy();
    expect(screen.queryByText(/for an uncommon crate/)).toBeNull();
  });
});

describe("the bundles", () => {
  it("stay folded until 'Show all N bundles', then list each priced or 'No price', with 'Cheapest' on one", async () => {
    await open();
    const card = cardOf("Apprentice Herbs");
    expect(card.queryByTestId(CRATES_TEST_IDS.bundle)).toBeNull();
    await fireEvent.press(card.getByRole("button", { name: "Show all 5 bundles" }));
    const bundles = card.getAllByTestId(CRATES_TEST_IDS.bundle);
    expect(bundles).toHaveLength(5);
    expect(within(bundles[0]).getByText("20 ×")).toBeTruthy();
    // "×" is read as "times", so the count is read as the number alone.
    expect(within(bundles[0]).getByLabelText("20")).toBeTruthy();
    expect(within(bundles[0]).getByText("~5s")).toBeTruthy();
    expect(within(bundles[0]).getByText(CRATE_CHEAPEST_LABEL)).toBeTruthy();
    expect(within(bundles[1]).getByText("~16s")).toBeTruthy();
    expect(within(bundles[3]).getByText(CRATES_MESSAGES.noPrice)).toBeTruthy();
    expect(card.getAllByText(CRATE_CHEAPEST_LABEL)).toHaveLength(1);
    expect(card.getAllByText(CRATES_MESSAGES.noPrice)).toHaveLength(2);
  });

  it("mark nothing as cheapest when none has a price", async () => {
    await open();
    const card = cardOf("Apprentice Curiosities");
    await fireEvent.press(card.getByRole("button", { name: "Show all 4 bundles" }));
    expect(card.queryByText(CRATE_CHEAPEST_LABEL)).toBeNull();
    expect(card.getAllByText(CRATES_MESSAGES.noPrice)).toHaveLength(4);
  });
});

describe("the tiers and searching", () => {
  it("filter through the link, each chip with its count, without adding to Back", async () => {
    await open();
    expect(screen.getByRole("radio", { name: `Tier: All, ${ALL}`, checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Tier: Artisan, 8" }));
    expect(screen).toHaveSearchParams({ tier: "artisan" });
    expect(await screen.findByText(count(8))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("start from a link's search by crate or material name, keep typing off the route, and read the count once typing stops", async () => {
    await open(`${PAGE}?q=peacebloom`);
    expect(await screen.findByDisplayValue("peacebloom")).toBeTruthy();
    expect(screen.getByText(count(1))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(CRATES_MESSAGES.searchLabel), "thorium widget");
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(count(1), { queue: true });
    expect(screen).toHaveSearchParams({ q: "peacebloom" });
    expect(said()).toEqual([count(1)]);
  });

  it("name the search when nothing matches and clear it", async () => {
    await open(`${PAGE}?tier=expert&q=zzzz`);
    expect(await screen.findByText(professionEmptyMessage("crates", "zzzz"))).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search and filters"));
    expect(await screen.findByText(count(ALL))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("sorts from a sheet and keeps unknown prices last in both directions", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Sort/ }));
    await fireEvent.press(await screen.findByText("Total (high to low)"));
    expect(screen).toHaveSearchParams({ sort: "total", dir: "desc" });
    const perReward = screen.getAllByTestId(CRATES_TEST_IDS.perReward).map((node) => node.props.children as string);
    expect(perReward.slice(0, 4)).toEqual(["~13s 50c per reward", "~9s per reward", "~2s per reward", "~40c profit per reward"]);
  });
});

describe("the house", () => {
  it("changes only ?house= when picked, never the player's faction, and reads the house out once", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: null, characterSlug: null, zoneId: null, position: null });
    const sent = await open(`${PAGE}?tier=artisan`);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(screen).toHaveSearchParams({ tier: "artisan", house: "horde" });
    expect(readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as { faction: string }, { faction: "none" }).faction).toBe(FACTION.alliance);
    await waitFor(() => expect(sent.some((request) => request.route === PRICES && request.params.faction === "horde")).toBe(true));
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(said().filter((message) => message === "Horde auction house")).toHaveLength(1);
  });
});

describe("while the prices load", () => {
  it("shows every card at once, with a bar where each price goes, and no total yet", async () => {
    restore = swapArchive(memoryArchive());
    serve({ [PRICES]: () => new Promise(() => undefined), [STATE]: () => new Promise(() => undefined) });
    await renderApp(PAGE);
    expect(await screen.findAllByTestId(CRATES_TEST_IDS.card)).toHaveLength(ALL);
    expect(within(cards()[0]).getAllByTestId(PROFESSION_TEST_IDS.priceSlot, HIDDEN).length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByTestId(CRATES_TEST_IDS.perReward)).toBeNull();
    expect(screen.queryByText(CRATE_NO_TOTAL)).toBeNull();
    expect(screen.getByText(count(ALL))).toBeTruthy();
  });
});

describe("when the prices don't load", () => {
  it("shows the crates with 'No total', a banner that says why, and a retry that loads them in place", async () => {
    restore = swapArchive(memoryArchive());
    let answer: FakeRoute = offline;
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderApp(PAGE);
    const banner = await screen.findByTestId(PRICE_TEST_IDS.failed);
    expect(within(banner).getByText(couldntLoadPricesText(CRATES_MESSAGES.withoutPrices))).toBeTruthy();
    // One "No price" for the card, not four lines of it: the banner says why.
    expect(within(cards()[0]).getAllByText(CRATES_MESSAGES.noPrice)).toHaveLength(1);
    expect(screen.queryByText(CRATE_NO_TOTAL)).toBeNull();
    expect(screen.queryByText(/^Cheapest bundle: /)).toBeNull();
    answer = ok(CRATE_PRICES);
    await fireEvent.press(within(banner).getByRole("button", { name: PRICE_MESSAGES.retry }));
    expect(await screen.findAllByTestId(CRATES_TEST_IDS.perReward)).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId(PRICE_TEST_IDS.failed)).toBeNull());
  });
});
