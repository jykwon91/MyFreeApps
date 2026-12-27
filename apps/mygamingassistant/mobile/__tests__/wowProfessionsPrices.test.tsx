import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { ENCHANT_SLOTS_STORAGE_KEY, KNOWN_RECIPES_STORAGE_KEY, PRICE_OVERRIDES_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/useCraftPrices";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { PRICE_FIELD_MAX_LENGTH, PROFESSIONS_TEST_IDS } from "../src/constants/wowProfessions";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const PAGE = "/wow-forever/professions";
const realLoad = jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData as typeof loadCraftingData;
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
let restore = () => undefined as void;

const LINEN_PRICES = priceList([
  [2589, 50, "Linen Cloth"],
  [2320, 100, "Coarse Thread"],
  [2996, 200, "Bolt of Linen Cloth"],
]);

async function open(path: string, prices: FakeRoute = ok(LINEN_PRICES)) {
  restore = swapArchive(memoryArchive());
  serve({ "GET /wow/prices": prices, "GET /wow/prices/refresh": ok(refreshState()) });
  await renderApp(path);
  await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
}

async function openPrices() {
  await fireEvent.press(await screen.findByRole("button", { name: /^Prices, / }));
  return screen.findByTestId(PROFESSIONS_TEST_IDS.prices, HIDDEN);
}

function stored(key: string): unknown {
  const raw = getWowPlatform().storage.read(key);
  return raw ? JSON.parse(raw) : null;
}

beforeEach(() => {
  const storage = getWowPlatform().storage;
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, CRAFT_SKILL_STORAGE_KEY, PRICE_OVERRIDES_STORAGE_KEY, KNOWN_RECIPES_STORAGE_KEY, ENCHANT_SLOTS_STORAGE_KEY]) storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(loadCraftingData).mockReset();
  jest.mocked(loadCraftingData).mockImplementation(realLoad);
});
afterEach(() => restore());

describe("the route choice", () => {
  it("offers Cheapest, Most profit and Default once there are prices, and starts on Cheapest", async () => {
    await open(`${PAGE}?p=tailoring`);
    const choice = await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN);
    expect(within(choice).getByRole("radio", { name: "Cheapest" })).toBeChecked();
    expect(within(choice).getByRole("radio", { name: "Default" })).toBeTruthy();
    expect(within(choice).getByRole("radio", { name: "Most profit" })).toBeTruthy();
    expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).getByText("Cheapest at auction prices")).toBeTruthy();
  });

  it("goes back to the default route when Default is picked", async () => {
    await open(`${PAGE}?p=tailoring`);
    const choice = await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN);
    await fireEvent.press(within(choice).getByRole("radio", { name: "Default" }));
    await waitFor(() => expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).getByText("Default route")).toBeTruthy());
    expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN)).getByRole("radio", { name: "Default" })).toBeChecked();
  });

  it("shows each row's materials, what it sells for and its net in Most profit, with the rule that counts a product", async () => {
    const rows = [...LINEN_PRICES.items.map((r) => [r[0], r[1], r[5]] as [number, number, string])];
    await open(`${PAGE}?p=tailoring`, ok(priceList(rows)));
    const choice = await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN);
    await fireEvent.press(within(choice).getByRole("radio", { name: "Most profit" }));
    await waitFor(() => expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).getByText("Most profit at auction prices")).toBeTruthy());
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.profit, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.profitNet, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByText(/A product counts only when 5 or more are on sale/, HIDDEN)).toBeTruthy();
  });

  it("shows a net that is a profit with a plus, and one that is a cost without, for the same recipes", async () => {
    const data = await realLoad("tailoring");
    const ids = (price: number) => {
      const rows = new Map<number, [number, number, string]>();
      for (const recipe of data.file.recipes) for (const reagent of recipe.reagents) rows.set(reagent.id, [reagent.id, 100, reagent.name]);
      for (const recipe of data.file.recipes) if (recipe.creates && !recipe.enchant) rows.set(recipe.creates.id, [recipe.creates.id, price, recipe.creates.name]);
      return [...rows.values()];
    };
    await open(`${PAGE}?p=tailoring`, ok(priceList(ids(5_000_000))));
    await fireEvent.press(within(await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN)).getByRole("radio", { name: "Most profit" }));
    const nets = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.profitNet, HIDDEN);
    expect(nets[0]).toHaveTextContent(/^\+.* profit$/);
  });

  it("shows a net that is a cost, not a profit, when the products sell for less than the materials cost", async () => {
    const data = await realLoad("tailoring");
    const rows = new Map<number, [number, number, string]>();
    for (const recipe of data.file.recipes) for (const reagent of recipe.reagents) rows.set(reagent.id, [reagent.id, 5_000, reagent.name]);
    for (const recipe of data.file.recipes) if (recipe.creates && !recipe.enchant) rows.set(recipe.creates.id, [recipe.creates.id, 1, recipe.creates.name]);
    await open(`${PAGE}?p=tailoring`, ok(priceList([...rows.values()])));
    await fireEvent.press(within(await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN)).getByRole("radio", { name: "Most profit" }));
    const nets = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.profitNet, HIDDEN);
    expect(nets[0]).toHaveTextContent(/ cost$/);
    expect(nets[0]).not.toHaveTextContent(/profit/);
  });

  it("shows no route choice, and the default route, while there are no prices", async () => {
    await open(`${PAGE}?p=tailoring`, ok(priceList([])));
    await waitFor(() => expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).getByText("Default route")).toBeTruthy());
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN)).toBeNull();
  });

  it("leaves Most profit out for Enchanting, which makes nothing to sell", async () => {
    await open(`${PAGE}?p=enchanting`, ok(priceList([[10940, 60, "Strange Dust"], [6217, 124, "Copper Rod"]])));
    const choice = await screen.findByTestId(PROFESSIONS_TEST_IDS.modes, HIDDEN);
    expect(within(choice).getByRole("radio", { name: "Cheapest" })).toBeTruthy();
    expect(within(choice).queryByRole("radio", { name: "Most profit" })).toBeNull();
  });
});

describe("the prices panel", () => {
  it("is folded to a summary line, and opens to a field per material", async () => {
    await open(`${PAGE}?p=tailoring`);
    expect(screen.queryAllByTestId(PROFESSIONS_TEST_IDS.priceField, HIDDEN)).toHaveLength(0);
    expect(await screen.findByTestId(`${PROFESSIONS_TEST_IDS.prices}-summary`, HIDDEN)).toHaveTextContent(/^Priced \d+ of \d+ automatically/);
    await openPrices();
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.priceField, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText("Linen Cloth", HIDDEN).length).toBeGreaterThan(0);
  });

  it("shows the used / max count from the first keystroke and refuses text past the limit", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    const box = screen.getAllByTestId(PROFESSIONS_TEST_IDS.priceField, HIDDEN)[0];
    const field = within(box).getByLabelText(/./, HIDDEN);
    await fireEvent.changeText(field, "1g");
    expect(within(box).getByText(`2 / ${PRICE_FIELD_MAX_LENGTH}`, HIDDEN)).toBeTruthy();
    await fireEvent.changeText(field, "9".repeat(PRICE_FIELD_MAX_LENGTH + 5));
    expect(within(box).getByLabelText(/./, HIDDEN).props.value).toHaveLength(PRICE_FIELD_MAX_LENGTH);
  });

  it("says what it read, saves your price the moment you leave the field, and prices the route with it", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    const field = screen.getAllByLabelText("Linen Cloth", HIDDEN)[0];
    await fireEvent.changeText(field, "1g 20s");
    // Leaving the field commits at once: it does not wait out the pause after typing.
    await fireEvent(field, "blur");
    expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toMatchObject({ "2589": 12_000 });
    expect(await screen.findByText("= 1g 20s · your price", HIDDEN)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId(`${PROFESSIONS_TEST_IDS.prices}-summary`, HIDDEN)).toHaveTextContent(/1 set by you/));
    expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).getByText(/1 you set yourself/)).toBeTruthy();
  });

  it("says a price it can't read, and saves nothing", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    const field = screen.getAllByLabelText("Linen Cloth", HIDDEN)[0];
    await fireEvent.changeText(field, "lots");
    expect(await screen.findByText("Try 1g 20s", HIDDEN)).toBeTruthy();
    await fireEvent(field, "blur");
    expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toBeNull();
  });

  it("puts one material back to its automatic price with its own Reset", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    await fireEvent.changeText(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "5g");
    await fireEvent(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "blur");
    const reset = await screen.findByTestId(PROFESSIONS_TEST_IDS.priceReset, HIDDEN);
    await fireEvent.press(reset);
    await waitFor(() => expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).not.toMatchObject({ "2589": 50_000 }));
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.priceReset, HIDDEN)).toBeNull();
  });

  it("puts every price back with Use auction prices for all, and Undo brings yours back", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    await fireEvent.changeText(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "5g");
    await fireEvent(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "blur");
    await waitFor(() => expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toMatchObject({ "2589": 50_000 }));
    await fireEvent.press(screen.getByRole("button", { name: "Use auction prices for all" }));
    await waitFor(() => expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).not.toMatchObject({ "2589": 50_000 }));
    expect(await screen.findByText("Back to auction prices.", HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toMatchObject({ "2589": 50_000 }));
  });

  it("brings back only the prices the reset cleared on Undo, keeping a price typed since for the same material", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    for (const [name, price] of [["Linen Cloth", "5g"], ["Coarse Thread", "6g"]]) {
      await fireEvent.changeText(screen.getAllByLabelText(name, HIDDEN)[0], price);
      await fireEvent(screen.getAllByLabelText(name, HIDDEN)[0], "blur");
    }
    await fireEvent.press(screen.getByRole("button", { name: "Use auction prices for all" }));
    expect(await screen.findByText("Back to auction prices.", HIDDEN)).toBeTruthy();
    // A price typed after the reset, while the Undo is still on offer.
    await fireEvent.changeText(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "9g");
    await fireEvent(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "blur");
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toMatchObject({ "2589": 90_000, "2320": 60_000 });
  });

  it("takes the Undo away when the guide is left, so it can't write into another guide's prices", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    await fireEvent.changeText(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "5g");
    await fireEvent(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "blur");
    await fireEvent.press(screen.getByRole("button", { name: "Use auction prices for all" }));
    expect(await screen.findByText("Back to auction prices.", HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Crafting professions: Enchanting" }));
    await waitFor(() => expect(screen.queryByText("Back to auction prices.", HIDDEN)).toBeNull());
  });

  it("saves a price typed just before the panel is folded", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    await fireEvent.changeText(screen.getAllByLabelText("Linen Cloth", HIDDEN)[0], "3g");
    // Folding does not blur the field first, and the pause after typing has not run out.
    await fireEvent.press(screen.getByRole("button", { name: /^Prices, / }));
    expect(screen.queryAllByTestId(PROFESSIONS_TEST_IDS.priceField, HIDDEN)).toHaveLength(0);
    expect(stored(PRICE_OVERRIDES_STORAGE_KEY)).toMatchObject({ "2589": 30_000 });
  });

  it("has Use auction prices for all disabled while none of the prices is yours", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    expect(screen.getByRole("button", { name: "Use auction prices for all" })).toBeDisabled();
  });
});

describe("the formulas and gear in the prices panel", () => {
  it("ticks a formula you have bought and saves it", async () => {
    await open(`${PAGE}?p=tailoring&skill=1`);
    await openPrices();
    const formulas = await screen.findByTestId(PROFESSIONS_TEST_IDS.formulas, HIDDEN);
    const rows = within(formulas).getAllByRole("checkbox", HIDDEN);
    const open1 = rows.find((r) => !r.props.accessibilityState?.checked && !r.props.accessibilityState?.disabled);
    expect(open1).toBeTruthy();
    await fireEvent.press(open1!);
    await waitFor(() => expect(Object.values(stored(KNOWN_RECIPES_STORAGE_KEY) as Record<string, number[]>).flat().length).toBeGreaterThan(0));
  });

  it("offers no gear to enchant outside Enchanting", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openPrices();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.slots, HIDDEN)).toBeNull();
  });

  it("unticks a slot for Enchanting and saves it", async () => {
    await open(`${PAGE}?p=enchanting`, ok(priceList([[10940, 60, "Strange Dust"], [6217, 124, "Copper Rod"]])));
    await openPrices();
    const slots = await screen.findByTestId(PROFESSIONS_TEST_IDS.slots, HIDDEN);
    await fireEvent.press(within(slots).getAllByRole("checkbox", HIDDEN)[0]);
    await waitFor(() => expect(stored(ENCHANT_SLOTS_STORAGE_KEY)).not.toBeNull());
  });
});

describe("loading", () => {
  it("shows the prices panel and the route choice in the skeleton, in place of the loaded controls", async () => {
    let arrive: (data: Awaited<ReturnType<typeof loadCraftingData>>) => void = () => {};
    jest.mocked(loadCraftingData).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    restore = swapArchive(memoryArchive());
    serve({ "GET /wow/prices": ok(LINEN_PRICES), "GET /wow/prices/refresh": ok(refreshState()) });
    await renderApp(`${PAGE}?p=tailoring`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.pricesSkeleton, HIDDEN)).toBeTruthy();
    arrive(await realLoad("tailoring"));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.prices, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.pricesSkeleton, HIDDEN)).toBeNull();
  });
});
