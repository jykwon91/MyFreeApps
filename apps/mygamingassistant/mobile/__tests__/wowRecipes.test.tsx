import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { RECIPE_CATEGORY_LABELS, RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { loadRecipeBook } from "@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook";
import { learnSummary } from "@mygamingassistant/api-client/wow/lib/recipes/learnSummary";
import { materialsLabel } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { RECIPES_MESSAGES, RECIPES_TEST_ID, RECIPES_TEST_IDS } from "../src/constants/wowRecipes";
import { PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { refreshState, memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";
import { priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/recipes";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const HIDDEN = { includeHiddenElements: true };
let book: readonly RecipeEntry[];
let restore = () => undefined as void;

const rowButton = (entry: RecipeEntry) => screen.getByRole("button", { name: new RegExp(`^${entry.name}, ${RECIPE_PROFESSION_LABELS[entry.profession]} ${entry.skill}`) });
const search = (text: string) => fireEvent.changeText(screen.getByLabelText(RECIPES_MESSAGES.searchLabel), text);
const total = () => book.length;

async function open(path = PAGE, prices = priceList([])) {
  restore = swapArchive(memoryArchive());
  serve({ [PRICES]: ok(prices), [STATE]: ok(refreshState()) });
  await renderApp(path);
  await screen.findByLabelText(RECIPES_MESSAGES.searchLabel, HIDDEN);
}

beforeAll(async () => {
  configureWowPlatform(phoneWowPlatform);
  book = await loadRecipeBook();
});

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
});
afterEach(() => restore());

const byName = (name: string, profession: RecipeEntry["profession"]) => {
  const entry = book.find((e) => e.name === name && e.profession === profession);
  if (!entry) throw new Error(`${name} is not in the recipe book`);
  return entry;
};

describe("opening the recipes", () => {
  it("shows the prompt, the filters and no recipe until there is something to list", async () => {
    await open();
    expect(screen.getByTestId(RECIPES_TEST_IDS.prompt)).toBeTruthy();
    expect(screen.queryAllByTestId(RECIPES_TEST_IDS.row)).toHaveLength(0);
    for (const id of [RECIPES_TEST_IDS.search, RECIPES_TEST_IDS.professions, RECIPES_TEST_IDS.category, RECIPES_TEST_IDS.faction]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(screen.getByTestId(RECIPES_TEST_ID)).toBeTruthy();
  });

  it("loads every recipe of every profession, each with an icon, from the bundled data", () => {
    expect(new Set(book.map((e) => e.profession)).size).toBe(8);
    expect(book.filter((e) => e.icon === null)).toHaveLength(0);
  });
});

describe("searching", () => {
  it("narrows to what matches, counts it, shows the ingredients and keeps the typing off the route", async () => {
    await open();
    await search("linen bandage");
    const bandage = byName("Linen Bandage", "firstaid");
    expect(await screen.findByText(bandage.name)).toBeTruthy();
    expect(screen.getByText(/^Showing \d+ of \d+$/)).toBeTruthy();
    expect(within(screen.getAllByTestId(RECIPES_TEST_IDS.reagents, HIDDEN)[0]).getByText(/Linen Cloth/, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("says which ingredient matched when the name didn't", async () => {
    await open();
    await search("silk cloth");
    expect((await screen.findAllByText("Uses Silk Cloth", HIDDEN)).length).toBeGreaterThan(0);
  });

  it("names nothing found and clears the search", async () => {
    await open();
    await search("zzzqqq");
    expect(await screen.findByText(RECIPES_MESSAGES.noMatch)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByTestId(RECIPES_TEST_IDS.prompt)).toBeTruthy();
  });
});

describe("the profession and Makes filters", () => {
  it("list a profession's recipes lowest skill first and keep the choice in the route", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Profession: First Aid" }));
    expect(screen).toHaveSearchParams({ p: "firstaid" });
    const expected = book.filter((e) => e.profession === "firstaid").length;
    expect(await screen.findByText(professionCountText(expected, total()))).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Profession: First Aid" }));
    expect(screen).toHaveSearchParams({});
  });

  it("filter by what a recipe makes", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${RECIPES_MESSAGES.makesFilter}`) }));
    await fireEvent.press(await screen.findByText(RECIPE_CATEGORY_LABELS.bandages));
    expect(screen).toHaveSearchParams({ c: "bandages" });
    const expected = book.filter((e) => e.category === "bandages").length;
    expect(await screen.findByText(professionCountText(expected, total()))).toBeTruthy();
  });
});

describe("an open recipe", () => {
  it("says it is known from the start, with its skill colours", async () => {
    await open(`${PAGE}?q=Bolt of Linen Cloth&p=tailoring`);
    const entry = byName("Bolt of Linen Cloth", "tailoring");
    expect(await screen.findByTestId(RECIPES_TEST_IDS.detail)).toBeTruthy();
    expect(screen.getByText(`Known when you train ${RECIPE_PROFESSION_LABELS.tailoring}`)).toBeTruthy();
    expect(screen.getByTestId(RECIPES_TEST_IDS.skillColors)).toHaveTextContent(new RegExp(`^Learn at ${entry.skill}`));
    expect(screen.getAllByTestId(RECIPES_TEST_IDS.learnSummary, HIDDEN)[0]).toHaveTextContent(`${RECIPE_PROFESSION_LABELS.tailoring} ${entry.skill} · ${learnSummary(entry)}`);
  });

  it("lists the trainers who teach a trainer recipe, for the faction chosen", async () => {
    const entry = book.find((e) => e.profession === "tailoring" && e.learn.kind === "trainer" && !e.learn.newInForever && e.skill >= 50 && e.skill < 125) as RecipeEntry;
    await open(`${PAGE}?q=${entry.name}&p=tailoring`);
    expect(await screen.findByTestId(RECIPES_TEST_IDS.trainers)).toBeTruthy();
    expect(within(screen.getByTestId(RECIPES_TEST_IDS.trainers)).getAllByText(/·/).length).toBeGreaterThan(0);
  });

  it("names the recipe item and where it is sold, taught or dropped", async () => {
    const entry = book.find((e) => e.learn.kind === "item" && e.recipeSources && e.recipeSources.vendors.length > 0 && e.profession === "tailoring") as RecipeEntry;
    await open(`${PAGE}?q=${entry.name}&p=tailoring`);
    expect(await screen.findByText("Sold by")).toBeTruthy();
    expect(screen.getByText("Learn from")).toBeTruthy();
  });

  it("marks a specialization recipe and a recipe nothing teaches yet", async () => {
    await open(`${PAGE}?q=Truesilver Gauntlets&p=blacksmithing`);
    expect(await screen.findByText("Armorsmith only", HIDDEN)).toBeTruthy();
    const unknown = book.find((e) => e.sourceUnknown && e.profession === "tailoring") as RecipeEntry;
    await act(async () => router.setParams({ q: unknown.name, p: "tailoring" }));
    expect((await screen.findAllByText(RECIPES_MESSAGES.sourceUnknown, HIDDEN)).length).toBeGreaterThan(0);
  });

  it("prices the materials and says which way is cheaper when the auction house has them", async () => {
    const entry = byName("Linen Bandage", "firstaid");
    const rows: [number, number, string][] = [...entry.reagents.map((r): [number, number, string] => [r.id, 100, r.name]), [entry.makes?.id ?? 0, 5000, entry.name]];
    await open(`${PAGE}?q=Linen Bandage&p=firstaid`, priceList(rows));
    const cost = await screen.findByTestId(RECIPES_TEST_IDS.craftCost);
    expect(await within(cost).findByText(/^Cheaper to craft/)).toBeTruthy();
    expect(within(cost).getByText(materialsLabel(entry.makes?.count ?? 1), { exact: false })).toBeTruthy();
    expect(screen.getByTestId(PRICE_TEST_IDS.credit)).toBeTruthy();
  });

  it("opens and closes from its row", async () => {
    await open(`${PAGE}?p=firstaid`);
    const entry = book.filter((e) => e.profession === "firstaid").sort((a, b) => a.skill - b.skill || a.name.localeCompare(b.name))[0];
    expect(screen.queryByTestId(RECIPES_TEST_IDS.detail)).toBeNull();
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${entry.name}, First Aid ${entry.skill}`) }));
    expect(screen.getByTestId(RECIPES_TEST_IDS.detail)).toBeTruthy();
    expect(rowButton(entry).props.accessibilityState).toMatchObject({ expanded: true });
    await fireEvent.press(rowButton(entry));
    expect(screen.queryByTestId(RECIPES_TEST_IDS.detail)).toBeNull();
  });
});

describe("a link to a recipe", () => {
  it("starts the search with its name, filters to its profession and opens the one recipe it names", async () => {
    await open(`${PAGE}?q=Linen Bandage&p=firstaid`);
    expect(screen.getByLabelText(RECIPES_MESSAGES.searchLabel).props.value).toBe("Linen Bandage");
    expect(await screen.findByTestId(RECIPES_TEST_IDS.detail)).toBeTruthy();
    expect(screen.getAllByTestId(RECIPES_TEST_IDS.detail)).toHaveLength(1);
  });

  it("opens nothing once the words are changed", async () => {
    await open(`${PAGE}?q=Linen Bandage&p=firstaid`);
    await search("Heavy Linen Bandage");
    await act(async () => undefined);
    expect(screen.queryByTestId(RECIPES_TEST_IDS.detail)).toBeNull();
  });
});

describe("the faction", () => {
  it("is chosen on the screen and saved with the player's settings", async () => {
    await open();
    await fireEvent.press(within(screen.getByTestId(RECIPES_TEST_IDS.faction)).getByRole("radio", { name: "Horde" }));
    expect(JSON.parse(getWowPlatform().storage.read(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}")).toMatchObject({ faction: "H" });
  });
});
