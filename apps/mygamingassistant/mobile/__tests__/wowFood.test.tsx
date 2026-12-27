import { FOOD_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { loadFoodPageData } from "@mygamingassistant/api-client/wow/food/loadFoodPageData";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { FoodPageData } from "@mygamingassistant/api-client/wow/types/foodPageData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { FOOD_DETAIL_TEST_ID, FOOD_MESSAGES, FOOD_RUNNERS_UP, FOOD_SKELETON, FOOD_TEST_ID, FOOD_TEST_IDS } from "../src/constants/wowFood";
import { PROFESSION_TEST_IDS } from "../src/constants/wowProfessionTiers";
import { PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { priceList, EARLY } from "../test-support/wowPriceFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail or hang for one call.
jest.mock("@mygamingassistant/api-client/wow/food/loadFoodPageData", () => ({
  loadFoodPageData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/food/loadFoodPageData").loadFoodPageData),
}));

const PAGE = "/wow-forever/food";
const WARRIOR = "?lvl=35&class=warrior&act=leveling";
const HIDDEN = { includeHiddenElements: true };
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const load = jest.mocked(loadFoodPageData);
let data: FoodPageData;
let restore = () => undefined as void;

/** At level 35, for a leveling Warrior: the best cooked food, its first runner-ups, and what a Cooking skill of 50 can make. */
const TOP = { id: 13_932, name: "Poached Sunscale Salmon" };
const RUNNERS_UP = ["Cooked Glossy Mightfish", "Savory Stag Sliders", "Bear Brisket"];
const SALMON = { id: 13_760, name: "Raw Sunscale Salmon" };

const food = (name: string) => data.foods.find((each) => each.name === name)!;
const noPrices = () => ({ [PRICES]: () => ({ status: 200, data: priceList([]) }), [STATE]: () => ({ status: 200, data: refreshState() }) });

async function open(query = WARRIOR) {
  await renderApp(`${PAGE}${query}`);
  await screen.findByTestId(FOOD_TEST_IDS.topPick);
}

async function pick(field: RegExp, choice: string) {
  await fireEvent.press(screen.getByRole("button", { name: field }));
  await fireEvent.press(screen.getByRole("radio", { name: choice }));
}

beforeAll(async () => {
  data = await jest.requireActual("@mygamingassistant/api-client/wow/food/loadFoodPageData").loadFoodPageData();
});

beforeEach(() => {
  getWowPlatform().storage.remove(FOOD_SETTINGS_STORAGE_KEY);
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  load.mockClear();
  restore = swapArchive(memoryArchive());
  serve(noPrices());
});
afterEach(() => restore());

describe("opening What should I eat?", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^What should I eat\?, What to eat and drink, and the best food to cook\./ }));
    expect(await screen.findByTestId(FOOD_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("asks for a level before it answers, and shows the footer", async () => {
    await renderApp(PAGE);
    expect(await screen.findByText(FOOD_MESSAGES.enterLevel)).toBeTruthy();
    expect(screen.queryByTestId(FOOD_TEST_IDS.topPick)).toBeNull();
    expect(within(screen.getByTestId(FOOD_TEST_ID)).getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });

  it("takes its level and class from the saved player when the address names neither", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "mage", zoneId: null, level: 35, position: null, characterSlug: null });
    await renderApp(PAGE);
    expect(await screen.findByTestId(FOOD_TEST_IDS.topPick)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Class, Mage" })).toBeTruthy();
    expect(screen.getByDisplayValue("35")).toBeTruthy();
  });
});

describe("the answer", () => {
  it("says who it is for, then the best pick with why, how to learn it and what it does", async () => {
    await open();
    expect(screen.getByText("Best food for a level 35 Warrior leveling.")).toBeTruthy();
    const best = within(screen.getByTestId(FOOD_TEST_IDS.topPick));
    expect(best.getByText("Best pick")).toBeTruthy();
    expect(best.getByText(TOP.name)).toBeTruthy();
    expect(best.getByText(/for 15 min — worth the most to a level 35 Warrior\.$/)).toBeTruthy();
    expect(best.getByText("Needs a recipe · Cooking 250")).toBeTruthy();
  });

  it("lists the next three foods, and eight on Show more", async () => {
    await open();
    const rows = () => screen.getAllByTestId(FOOD_TEST_IDS.pickRow);
    expect(rows()).toHaveLength(FOOD_RUNNERS_UP.first);
    expect(rows().map((row) => within(row).getAllByRole("button")[0].props.accessibilityLabel.split(",")[0])).toEqual(RUNNERS_UP);
    await fireEvent.press(screen.getByRole("button", { name: FOOD_MESSAGES.showMore }));
    expect(rows()).toHaveLength(FOOD_RUNNERS_UP.more);
    expect(screen.queryByRole("button", { name: FOOD_MESSAGES.showMore })).toBeNull();
  });

  it("gives every food an icon beside its name", async () => {
    await open();
    for (const block of [screen.getByTestId(FOOD_TEST_IDS.topPick), ...screen.getAllByTestId(FOOD_TEST_IDS.pickRow), ...screen.getAllByTestId(FOOD_TEST_IDS.restoreOption)]) {
      expect(within(block).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    }
  });

  it("offers food for a Warrior but no drink, and a Mage's free ones first", async () => {
    await open();
    expect(screen.getByTestId(`${FOOD_TEST_IDS.restore}-food`)).toBeTruthy();
    expect(screen.queryByTestId(`${FOOD_TEST_IDS.restore}-drink`)).toBeNull();
    await act(async () => router.setParams({ class: "mage" }));
    expect(await screen.findByTestId(`${FOOD_TEST_IDS.restore}-drink`)).toBeTruthy();
    const [mageFood, mageDrink] = screen.getAllByTestId(FOOD_TEST_IDS.restoreMage);
    expect(within(mageFood).getByText("Conjured Sourdough")).toBeTruthy();
    expect(within(mageFood).getByText("Free from a Mage · Mage level 42")).toBeTruthy();
    expect(within(mageDrink).getByText("Conjured Mineral Water")).toBeTruthy();
  });

  it("lists a food that is both bought and cookable once per way, with distinct keys (Longjaw Mud Snapper at level 5)", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await open("?lvl=5&class=warrior&act=healing");
    expect(errors.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    errors.mockRestore();
  });

  it("says how to get each other option and what it restores", async () => {
    await open();
    const section = within(screen.getByTestId(`${FOOD_TEST_IDS.restore}-food`));
    expect(section.getAllByText("2,688 health over 30 sec").length).toBeGreaterThan(0);
    expect(section.getAllByText(/^Level 35 · Buy from /).length).toBeGreaterThan(0);
    expect(section.getAllByText("Level 35 · Cook it, or buy it at the auction house").length).toBeGreaterThan(0);
  });

  it("shows what a Cooking skill can make now, and what is worth training for", async () => {
    await open(`${WARRIOR}&skill=50`);
    expect(within(screen.getByTestId(FOOD_TEST_IDS.topPick)).getByText("Longjaw Mud Snapper")).toBeTruthy();
    const train = within(screen.getByTestId(FOOD_TEST_IDS.trainTarget));
    expect(train.getByText("Worth training for")).toBeTruthy();
    expect(train.getByText(TOP.name)).toBeTruthy();
    expect(train.getByText(/is better, but your Cooking is 50\.$/)).toBeTruthy();
  });

  it("says when the next upgrade comes", async () => {
    await open();
    const next = within(screen.getByTestId(FOOD_TEST_IDS.nextUpgrade));
    expect(next.getByText("Next upgrade at level 55")).toBeTruthy();
    expect(next.getByText("Prowler Steak")).toBeTruthy();
  });

  it("opens the About row with the client build and what isn't known", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: FOOD_MESSAGES.aboutPicker }));
    expect(await screen.findByText(new RegExp(`build ${data.build.replace(/\./g, "\\.")}`))).toBeTruthy();
    expect(screen.getByText(/Only one Well Fed buff is active at a time/)).toBeTruthy();
  });
});

describe("changing the question", () => {
  it("answers as a level is typed and remembers it for next time", async () => {
    await renderApp(PAGE);
    const level = await screen.findByLabelText(/^Level/);
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "35");
    expect(await screen.findByTestId(FOOD_TEST_IDS.topPick)).toBeTruthy();
    expect(readStored(FOOD_SETTINGS_STORAGE_KEY, (raw) => raw, null)).toMatchObject({ level: 35 });
    expect(screen).toHaveSearchParams(expect.objectContaining({ lvl: "35" }));
  });

  it("changes the pick with the activity, and keeps it in the address", async () => {
    await open();
    await pick(/^What are you doing\?/, "Just healing");
    expect(screen).toHaveSearchParams(expect.objectContaining({ act: "healing" }));
    expect(screen.getByText("Best food for a level 35 Warrior eating between fights.")).toBeTruthy();
    expect(within(screen.getByTestId(FOOD_TEST_IDS.topPick)).getByText(/^Heals the most of what you can eat: /)).toBeTruthy();
  });

  it("changes the class and sets the spec back to any", async () => {
    await open();
    await pick(/^Class, /, "Priest");
    expect(screen.getByRole("button", { name: "Class, Priest" })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Spec, ${FOOD_MESSAGES.anySpec}` })).toBeTruthy();
    expect(screen.getByText(/^Best food for a level 35 Priest/)).toBeTruthy();
  });
});

describe("a food's page", () => {
  it("opens from the pick carrying the question, and Back returns to the picker as it was", async () => {
    await open(`${WARRIOR}&skill=50`);
    await fireEvent.press(within(screen.getByTestId(FOOD_TEST_IDS.trainTarget)).getByRole("button", { name: new RegExp(`^${TOP.name}`) }));
    expect(await screen.findByTestId(FOOD_TEST_IDS.header)).toBeTruthy();
    expect(screen).toHavePathname(`${PAGE}/${TOP.id}`);
    expect(screen).toHaveSearchParams(expect.objectContaining({ lvl: "35", class: "warrior", skill: "50", act: "leveling" }));
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
    expect(screen.getByTestId(FOOD_TEST_IDS.trainTarget)).toBeTruthy();
  });

  it("opens on a linked food with the menu underneath, and says what it does, how to learn it and where to cook it", async () => {
    await renderApp(`${PAGE}/${TOP.id}?lvl=35&skill=240`);
    const header = within(await screen.findByTestId(FOOD_TEST_IDS.header));
    expect(header.getByText(TOP.name)).toBeTruthy();
    expect(header.getByText("Buy the recipe from Gikkix in Steamwheedle Port, Tanaris.")).toBeTruthy();
    expect(header.getByText("Eat at level 35")).toBeTruthy();
    const effect = within(screen.getByTestId(FOOD_TEST_IDS.effect));
    expect(effect.getByText(/^Well Fed: .* for 15 min$/)).toBeTruthy();
    expect(effect.getByText(/^Heals /)).toBeTruthy();
    const recipe = within(screen.getByTestId(FOOD_TEST_IDS.recipe));
    expect(recipe.getByText(/^Cooking 250 to learn/)).toBeTruthy();
    expect(recipe.getByText(/You have 240 — 10 to go\./)).toBeTruthy();
    expect(recipe.getByText("Gikkix")).toBeTruthy();
    expect(within(screen.getByTestId(FOOD_TEST_IDS.cookAt)).getByText(/^At an Iron Oven/)).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("gives the recipe item and every ingredient an icon, and says where to get each ingredient", async () => {
    await renderApp(`${PAGE}/${TOP.id}`);
    const recipe = within(await screen.findByTestId(FOOD_TEST_IDS.recipe));
    expect(recipe.getByText("Recipe: Poached Sunscale Salmon")).toBeTruthy();
    expect(recipe.queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const [reagent] = screen.getAllByTestId(FOOD_TEST_IDS.reagent);
    expect(within(reagent).getByText(SALMON.name)).toBeTruthy();
    expect(within(reagent).getByText("1×")).toBeTruthy();
    expect(within(reagent).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(within(reagent).getByText(/^Fish for it in/)).toBeTruthy();
  });

  it("says to cook it next to a cooking fire, for a food that needs one", async () => {
    await renderApp(`${PAGE}/${food("Roasted Boar Meat").id}`);
    expect(within(await screen.findByTestId(FOOD_TEST_IDS.cookAt)).getByText(/^Next to a cooking fire/)).toBeTruthy();
  });

  it("says a trainer teaches a recipe that has no item", async () => {
    await renderApp(`${PAGE}/${food("Roasted Boar Meat").id}`);
    const recipe = within(await screen.findByTestId(FOOD_TEST_IDS.recipe));
    expect(recipe.getByText(FOOD_MESSAGES.trainerTeaches)).toBeTruthy();
  });

  it("names a link to no food, and offers the picker in its place", async () => {
    await renderApp(`${PAGE}/1`);
    expect(await screen.findByText(FOOD_MESSAGES.notFoundTitle)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: FOOD_MESSAGES.seeEvery }));
    expect(await screen.findByText(FOOD_MESSAGES.enterLevel)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
  });

  it("opens on the same ingredient prices the picker shows", async () => {
    serve({ [PRICES]: () => ({ status: 200, data: priceList([[TOP.id, 5_000, TOP.name], [SALMON.id, 2_000, SALMON.name]]) }), [STATE]: () => ({ status: 200, data: refreshState() }) });
    await renderApp(`${PAGE}/${TOP.id}`);
    const prices = within(await screen.findByTestId(FOOD_TEST_IDS.prices));
    expect(await prices.findByText(`Buy ${TOP.name} at the auction house`)).toBeTruthy();
    expect(prices.getByText("Ingredients for one cook")).toBeTruthy();
    expect(prices.getByText(formatCost(2_000))).toBeTruthy();
    expect(prices.getByText(formatCost(5_000))).toBeTruthy();
    expect(prices.getByText(`Cheaper to cook: saves ${formatCost(3_000)} on each one.`)).toBeTruthy();
  });
});

describe("prices", () => {
  it("shows what cooking and buying cost under a pick once the prices are in", async () => {
    serve({ [PRICES]: () => ({ status: 200, data: priceList([[TOP.id, 5_000, TOP.name], [SALMON.id, 2_000, SALMON.name]], EARLY) }), [STATE]: () => ({ status: 200, data: refreshState() }) });
    await open();
    const line = await within(screen.getByTestId(FOOD_TEST_IDS.topPick)).findByTestId(FOOD_TEST_IDS.priceLine);
    expect(line.props.children).toBe(`Cook ${formatCost(2_000)} · Buy ${formatCost(5_000)}`);
    expect(line.props.accessibilityLabel).toBe("Cook about 20 silver, Buy about 50 silver");
    expect(await screen.findByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
  });

  it("holds a loading bar where the price goes until the prices come", async () => {
    serve({ [PRICES]: () => new Promise(() => undefined), [STATE]: () => new Promise(() => undefined) });
    await open();
    expect(within(screen.getByTestId(FOOD_TEST_IDS.topPick)).getAllByTestId(PROFESSION_TEST_IDS.priceSlot, HIDDEN)).toHaveLength(1);
    expect(screen.queryByTestId(FOOD_TEST_IDS.priceLine)).toBeNull();
  });

  it("says it couldn't load them, offers to try again, and shows the food without prices", async () => {
    serve({ [PRICES]: () => ({ status: 500, data: null }), [STATE]: () => ({ status: 500, data: null }) });
    await open();
    expect(await screen.findByTestId(PRICE_TEST_IDS.failed)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByTestId(FOOD_TEST_IDS.priceLine)).toBeNull();
    expect(within(screen.getByTestId(FOOD_TEST_IDS.topPick)).getByText(TOP.name)).toBeTruthy();
  });
});

describe("while the food loads", () => {
  it("outlines the picker's blocks, which the loaded screen has under the same names", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${PAGE}${WARRIOR}`);
    expect(await screen.findByLabelText(FOOD_MESSAGES.loading, HIDDEN)).toBeTruthy();
    for (const id of [FOOD_TEST_IDS.inputs, FOOD_TEST_IDS.summary, `${FOOD_TEST_IDS.restore}-food`, FOOD_TEST_IDS.cooked, FOOD_TEST_IDS.topPick, FOOD_TEST_IDS.runnersUp]) {
      expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(FOOD_TEST_IDS.restoreOption, HIDDEN)).toHaveLength(FOOD_SKELETON.restoreRows);
    expect(screen.getAllByTestId(FOOD_TEST_IDS.pickRow, HIDDEN)).toHaveLength(FOOD_SKELETON.runnersUp);
  });

  it("has those blocks once loaded", async () => {
    await open();
    for (const id of [FOOD_TEST_IDS.inputs, FOOD_TEST_IDS.summary, `${FOOD_TEST_IDS.restore}-food`, FOOD_TEST_IDS.cooked, FOOD_TEST_IDS.topPick, FOOD_TEST_IDS.runnersUp]) {
      expect(screen.getAllByTestId(id)).toHaveLength(1);
    }
    expect(screen.queryByLabelText(FOOD_MESSAGES.loading, HIDDEN)).toBeNull();
  });

  it("outlines a food's page, section by section", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${PAGE}/${TOP.id}`);
    expect(await screen.findByLabelText(FOOD_MESSAGES.loadingFood, HIDDEN)).toBeTruthy();
    for (const id of [FOOD_TEST_IDS.header, FOOD_TEST_IDS.effect, FOOD_TEST_IDS.recipe, FOOD_TEST_IDS.prices, FOOD_TEST_IDS.reagents, FOOD_TEST_IDS.cookAt]) {
      expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(FOOD_TEST_IDS.reagent, HIDDEN)).toHaveLength(FOOD_SKELETON.reagents);
    // Each ingredient shows where to get it, with a Directions link a touch target tall.
    expect(screen.getAllByTestId(FOOD_TEST_IDS.directionsSkeleton, HIDDEN)).toHaveLength(FOOD_SKELETON.reagents);
  });

  it("says it couldn't load the picker and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(`${PAGE}${WARRIOR}`);
    expect(await screen.findByText(FOOD_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: FOOD_MESSAGES.retry }));
    expect(await screen.findByTestId(FOOD_TEST_IDS.topPick)).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("says it couldn't load a food and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(`${PAGE}/${TOP.id}`);
    expect(await screen.findByText(FOOD_MESSAGES.loadFoodError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: FOOD_MESSAGES.retry }));
    expect(await screen.findByTestId(FOOD_TEST_IDS.header)).toBeTruthy();
    expect(screen.getByTestId(FOOD_DETAIL_TEST_ID)).toBeTruthy();
  });
});
