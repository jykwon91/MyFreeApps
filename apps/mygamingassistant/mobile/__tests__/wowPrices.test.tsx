import { wowPricesApi } from "@mygamingassistant/api-client/wow/api/wowPricesApi";
import { PRICE_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/priceRefreshConfig";
import { loadItemPage } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { spokenCost, spokenPrice } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { ITEM_TEST_IDS } from "../src/constants/wowItems";
import PriceValue from "../src/features/wow/prices/PriceValue";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { ALLIANCE, memoryArchive, refreshState, renderPrices, useArchive } from "../test-support/wowPriceHarness";
import { EARLY, LATER, priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const ROBE_OF_THE_ARCHMAGE = 14152;
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const START = "POST /wow/prices/refresh";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const LINEN = priceList([[2589, 100, "Linen Cloth"]], EARLY);
const NEWER_LINEN = priceList([[2589, 250, "Linen Cloth"]], LATER);
const HIDDEN = { includeHiddenElements: true };
let restore = () => undefined as void;

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});
afterEach(() => restore());

describe("the status line", () => {
  it("is a skeleton, then Blizzard's credit with the snapshot's own age", async () => {
    restore = useArchive(memoryArchive());
    let arrive: () => void = () => undefined;
    serve({ [PRICES]: () => new Promise((resolve) => (arrive = () => resolve({ status: 200, data: LINEN }))), [STATE]: ok(refreshState()) });
    await renderPrices();
    expect(await screen.findByTestId(PRICE_TEST_IDS.skeleton)).toBeTruthy();
    await act(async () => arrive());
    expect(await screen.findByText(/^Prices from Blizzard \(PvP · Alliance AH, US\) · updated /)).toBeTruthy();
    expect(screen.queryByTestId(PRICE_TEST_IDS.skeleton)).toBeNull();
    expect(screen.queryByTestId(PRICE_TEST_IDS.savedNote)).toBeNull();
    expect(screen.queryByText(/out of date/)).toBeNull();
  });

  it("adds that the prices may be out of date once Blizzard's snapshot is more than 12 hours old", async () => {
    restore = useArchive(memoryArchive());
    serve({ [PRICES]: ok(priceList([[2589, 100, "Linen Cloth"]], "2020-01-01T00:00:00Z")), [STATE]: ok(refreshState()) });
    await renderPrices();
    expect(await screen.findByText(/these may be out of date/)).toBeTruthy();
  });

  it("stands the saved set in with a note until the live one lands, then replaces it", async () => {
    restore = useArchive(memoryArchive({ alliance: LINEN }));
    let arrive: () => void = () => undefined;
    serve({ [PRICES]: () => new Promise((resolve) => (arrive = () => resolve({ status: 200, data: NEWER_LINEN }))), [STATE]: ok(refreshState()) });
    await renderPrices();
    expect(await screen.findByText(PRICE_MESSAGES.savedChecking)).toBeTruthy();
    expect(screen.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(screen.queryByTestId(PRICE_TEST_IDS.failed)).toBeNull();
    await act(async () => arrive());
    await waitFor(() => expect(screen.queryByText(PRICE_MESSAGES.savedChecking)).toBeNull());
    expect(screen.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(getWowPlatform().priceArchive.read(ALLIANCE)).toBe(NEWER_LINEN);
  });

  it("keeps the saved set, and says the check failed, with a way to try again", async () => {
    restore = useArchive(memoryArchive({ alliance: LINEN }));
    const sent = serve({ [PRICES]: offline, [STATE]: offline });
    await renderPrices();
    const banner = await screen.findByText(PRICE_MESSAGES.failedSaved);
    expect(banner).toBeTruthy();
    expect(screen.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(screen.queryByText(PRICE_MESSAGES.savedChecking)).toBeNull();
    const before = sent.filter((request) => request.route === PRICES).length;
    await fireEvent.press(screen.getByRole("button", { name: PRICE_MESSAGES.retry }));
    await waitFor(() => expect(sent.filter((request) => request.route === PRICES).length).toBeGreaterThan(before));
  });

  it("keeps the live prices on screen and says they may be old when a later read fails", async () => {
    restore = useArchive(memoryArchive());
    let answer: FakeRoute = ok(LINEN);
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderPrices();
    await screen.findByTestId(PRICE_TEST_IDS.credit);
    answer = offline;
    await act(async () => {
      await store.dispatch(wowPricesApi.endpoints.getWowPrices.initiate(ALLIANCE, { forceRefetch: true, subscribe: false }));
    });
    expect(await screen.findByText(PRICE_MESSAGES.failedLive)).toBeTruthy();
    expect(screen.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
  });

  it("keeps its Try again button, busy, while the retry runs, then shows the prices", async () => {
    restore = useArchive(memoryArchive());
    let answer: FakeRoute = offline;
    serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderPrices();
    await screen.findByText("Couldn't load prices — showing nothing without prices.");
    let arrive: () => void = () => undefined;
    answer = () => new Promise((resolve) => (arrive = () => resolve({ status: 200, data: LINEN })));
    await fireEvent.press(screen.getByRole("button", { name: PRICE_MESSAGES.retry }));
    expect(screen.getByTestId(PRICE_TEST_IDS.failed)).toBeTruthy();
    expect(screen.queryByTestId(PRICE_TEST_IDS.skeleton)).toBeNull();
    expect(screen.getByRole("button", { name: /Trying again|Try again/ })).toBeBusy();
    await act(async () => arrive());
    expect(await screen.findByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(screen.queryByTestId(PRICE_TEST_IDS.failed)).toBeNull();
  });

  it("is a try-again line when nothing was saved and nothing loads, and loads for real when pressed", async () => {
    restore = useArchive(memoryArchive());
    let answer: FakeRoute = offline;
    const sent = serve({ [PRICES]: (body, params) => answer(body, params), [STATE]: offline });
    await renderPrices();
    expect(await screen.findByText("Couldn't load prices — showing nothing without prices.")).toBeTruthy();
    answer = ok(LINEN);
    await fireEvent.press(screen.getByRole("button", { name: PRICE_MESSAGES.retry }));
    expect(await screen.findByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(sent.filter((request) => request.route === PRICES).length).toBeGreaterThan(1);
  });
});

describe("a price", () => {
  it("is read in words, not letters, and is never 0 for an item with no price", async () => {
    await render(<PriceValue copper={12005 * 4} suffix="for 4" />);
    const price = screen.getByTestId(PRICE_TEST_IDS.value);
    expect(price.props.accessibilityLabel).toBe(`${spokenCost(12005 * 4)} for 4`);
    expect(price.props.accessibilityLabel).toMatch(/gold/);
    expect(spokenPrice(12005)).toBe("1 gold 20 silver 5 copper");
  });

  it("says there is no auction price rather than a 0", async () => {
    await render(<PriceValue copper={undefined} />);
    expect(screen.getByText(PRICE_MESSAGES.noPrice)).toBeTruthy();
    expect(screen.queryByText(/0c|~0/)).toBeNull();
  });
});

describe("Refresh now", () => {
  it("shows the success toast through the bridge once Blizzard has newer prices", async () => {
    restore = useArchive(memoryArchive());
    let state = refreshState();
    serve({
      [PRICES]: ok(LINEN),
      [STATE]: () => ({ status: 200, data: state }),
      [START]: () => {
        state = refreshState({ source_updated_at: LATER, fetched_at: LATER });
        return { status: 200, data: { status: "started", retry_after_seconds: 600 } };
      },
    });
    await renderPrices();
    await fireEvent.press(await screen.findByRole("button", { name: PRICE_REFRESH_COPY.button }));
    expect(await screen.findByRole("alert", { name: PRICE_REFRESH_COPY.success })).toBeTruthy();
  });

  it("shows the failure toast through the bridge when Blizzard doesn't answer the refresh", async () => {
    restore = useArchive(memoryArchive());
    let state = refreshState();
    serve({
      [PRICES]: ok(LINEN),
      [STATE]: () => ({ status: 200, data: state }),
      [START]: () => {
        state = refreshState({ refresh_failed_at: LATER });
        return { status: 200, data: { status: "started", retry_after_seconds: 600 } };
      },
    });
    await renderPrices();
    await fireEvent.press(await screen.findByRole("button", { name: PRICE_REFRESH_COPY.button }));
    expect(await screen.findByRole("alert", { name: PRICE_REFRESH_COPY.failed })).toBeTruthy();
  });

  it("shows the failure toast when the server refuses the press", async () => {
    restore = useArchive(memoryArchive());
    serve({ [PRICES]: ok(LINEN), [STATE]: ok(refreshState()), [START]: () => ({ status: 429, data: { detail: "slow down" } }) });
    await renderPrices();
    await fireEvent.press(await screen.findByRole("button", { name: PRICE_REFRESH_COPY.button }));
    expect(await screen.findByRole("alert", { name: PRICE_REFRESH_COPY.tooMany })).toBeTruthy();
  });

  it("is left out when the refresh state can't be read, as offline", async () => {
    restore = useArchive(memoryArchive({ alliance: LINEN }));
    serve({ [PRICES]: offline, [STATE]: offline });
    await renderPrices();
    await screen.findByText(PRICE_MESSAGES.failedSaved);
    await waitFor(() => expect(screen.queryByTestId(PRICE_TEST_IDS.refreshSkeleton, HIDDEN)).toBeNull());
    expect(screen.queryByRole("button", { name: PRICE_REFRESH_COPY.button })).toBeNull();
  });

  it("waits out the server's cooldown, saying how long", async () => {
    restore = useArchive(memoryArchive());
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    serve({ [PRICES]: ok(LINEN), [STATE]: ok(refreshState({ refresh_available_at: soon })) });
    await renderPrices();
    expect(await screen.findByText(/Refreshed recently — you can refresh again in \d minutes?\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: PRICE_REFRESH_COPY.button })).toBeDisabled();
  });
});

describe("the crafted section of an item page", () => {
  async function reagentOf(itemId: number) {
    const page = await loadItemPage(itemId);
    if (page.kind !== ITEM_PAGE_RESULT.found) throw new Error("not found");
    return page.page.facts.crafted[0].reagents[0];
  }

  it("shows one status line, and each material's price in words", async () => {
    restore = useArchive(memoryArchive());
    const reagent = await reagentOf(ROBE_OF_THE_ARCHMAGE);
    serve({ [PRICES]: ok(priceList([[reagent.id, 11_000, reagent.name]], EARLY)) });
    await renderApp(`/wow-forever/items/${ROBE_OF_THE_ARCHMAGE}`);
    const how = within(await screen.findByTestId(ITEM_TEST_IDS.howToGet));
    expect(await how.findByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
    expect(how.getAllByTestId(PRICE_TEST_IDS.credit)).toHaveLength(1);
    const prices = how.getAllByTestId(PRICE_TEST_IDS.value);
    const total = reagent.count > 1 ? `for ${reagent.count}` : "each";
    expect(prices[0].props.accessibilityLabel).toBe(`${spokenCost(11_000 * reagent.count)} ${total}`);
    // Android's screen reader skips a label on nested text, so the whole line carries the spoken prices.
    const spoken = `${reagent.count} ${reagent.name}, ${spokenCost(11_000 * reagent.count)} ${total}`;
    expect(how.getByLabelText(new RegExp(`^${reagent.count} ${reagent.name}, about `)).props.accessibilityLabel).toContain(spoken);
    expect(how.queryByText(/Materials for one craft|Buy one at the auction house/)).toBeNull();
  });

  it("works offline with nothing saved: the recipes show, and the line offers to try again", async () => {
    restore = useArchive(memoryArchive());
    serve({ [PRICES]: offline });
    await renderApp(`/wow-forever/items/${ROBE_OF_THE_ARCHMAGE}`);
    const how = within(await screen.findByTestId(ITEM_TEST_IDS.howToGet));
    expect(await how.findByText("Couldn't load prices — showing the recipes without prices.")).toBeTruthy();
    expect(how.getByText(/Tailoring 295/)).toBeTruthy();
    expect(how.getByRole("button", { name: PRICE_MESSAGES.retry })).toBeTruthy();
    expect(how.queryAllByTestId(PRICE_TEST_IDS.value)).toHaveLength(0);
  });

  it("shows the saved prices offline, with the note that they are saved", async () => {
    const reagent = await reagentOf(ROBE_OF_THE_ARCHMAGE);
    restore = useArchive(memoryArchive({ alliance: priceList([[reagent.id, 11_000, reagent.name]], EARLY) }));
    serve({ [PRICES]: offline });
    await renderApp(`/wow-forever/items/${ROBE_OF_THE_ARCHMAGE}`);
    const how = within(await screen.findByTestId(ITEM_TEST_IDS.howToGet));
    expect(await how.findByText(PRICE_MESSAGES.failedSaved)).toBeTruthy();
    expect(how.getAllByTestId(PRICE_TEST_IDS.value).length).toBeGreaterThan(0);
  });
});
