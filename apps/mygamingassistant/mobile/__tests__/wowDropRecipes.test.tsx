import { loadAllCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { loadWowIconFile } from "@mygamingassistant/api-client/wow/data/icons/loadWowIconFile";
import * as loaders from "@mygamingassistant/api-client/wow/lib/character/loadRecipeSpells";
import { RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { buildDropRecipes } from "@mygamingassistant/api-client/wow/lib/dropRecipes/buildDropRecipes";
import { dropRecipeSummary } from "@mygamingassistant/api-client/wow/lib/dropRecipes/dropRecipeSummary";
import { emptyDropRecipesMessage } from "@mygamingassistant/api-client/wow/lib/dropRecipes/emptyDropRecipesMessage";
import { selectDropRecipes } from "@mygamingassistant/api-client/wow/lib/dropRecipes/selectDropRecipes";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import { DROP_RECIPE_SORT } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSort";
import { DROP_RECIPE_SOURCE, type DropRecipeSource } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSource";
import { DROP_RECIPE_TRADE, type DropRecipeTrade } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeTrade";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_ID, DROP_RECIPES_TEST_IDS } from "../src/constants/wowDropRecipes";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { serveEmptyPrices } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/recipe-drops";
const HIDDEN = { includeHiddenElements: true };
/** Cards a windowed list has drawn when it opens: fewer than its first twelve. */
const FIRST_CARDS = 8;
let recipes: DropRecipe[];

const cards = () => screen.getAllByTestId(DROP_RECIPES_TEST_IDS.card);
const rows = (profession: DropRecipe["profession"], sort: DropRecipeSort = DROP_RECIPE_SORT.skill, filters: { source?: DropRecipeSource; trade?: DropRecipeTrade } = {}) =>
  selectDropRecipes(recipes, { profession, sort, source: filters.source ?? null, trade: filters.trade ?? null });
type DropRecipeSort = (typeof DROP_RECIPE_SORT)[keyof typeof DROP_RECIPE_SORT];
const countText = (n: number) => DROP_RECIPES_TEXT.count(n);
const card = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name.replace(/[-.]/g, "\\$&")}, where it drops\\.`) });

async function open(path = PAGE) {
  await renderApp(path);
  // Real text: the loading outline has the same test ids.
  await screen.findByText(/^\d+ recipes?( · .* knows \d+)?$/);
}

function savePlayer(patch: Record<string, unknown> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 37, characterSlug: null, zoneId: null, position: null, ...patch });
}

beforeAll(async () => {
  recipes = buildDropRecipes(await loadAllCraftingData(), await loadWowIconFile());
});

beforeEach(() => {
  serveEmptyPrices();
  getWowPlatform().storage.remove(PLAYER_OVERRIDES_STORAGE_KEY);
  savePlayer();
  store.dispatch(baseApi.util.resetApiState());
});

describe("opening the drop-only recipes", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Drop-only recipes, Recipes only monsters drop, where, and the odds\./ }));
    expect(await screen.findByTestId(DROP_RECIPES_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts on Enchanting by skill, with the website's count, the About row and one card per recipe", async () => {
    await open();
    const enchanting = rows("enchanting");
    expect(screen.getByText(countText(enchanting.length))).toBeTruthy();
    expect(screen.getByRole("button", { name: DROP_RECIPES_MESSAGES.aboutTitle })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Profession/ })).toBeTruthy();
    expect(cards().length).toBeGreaterThan(0);
  });

  it("compares with the website: a card's name, skill, kinds of place and summary come from the same helpers", async () => {
    await open();
    const [first] = rows("enchanting");
    const view = within(cards()[0]);
    expect(view.getByText(first.name)).toBeTruthy();
    expect(view.getByText(`Enchanting ${first.skill}`, HIDDEN)).toBeTruthy();
    expect(view.getByTestId(DROP_RECIPES_TEST_IDS.summary, HIDDEN)).toHaveTextContent(dropRecipeSummary(first));
    expect(view.getAllByTestId(DROP_RECIPES_TEST_IDS.source, HIDDEN)).toHaveLength(first.sources.length);
  });
});

describe("the profession and the order", () => {
  it("picks a profession from a sheet, writes it to the route and shows that profession's recipes", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Profession/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Blacksmithing" }));
    expect(screen).toHaveSearchParams({ p: "blacksmithing" });
    expect(await screen.findByText(countText(rows("blacksmithing").length))).toBeTruthy();
  });

  it("lists the best odds first when asked, as the website does", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Sort by Best odds" }));
    expect(screen).toHaveSearchParams({ sort: "odds" });
    const [best] = rows("enchanting", DROP_RECIPE_SORT.odds);
    expect(await within(cards()[0]).findByText(best.name)).toBeTruthy();
  });
});

describe("the filters", () => {
  it("narrows to a kind of place from the sheet, shows it as a chip and removes it from the chip", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Where it drops: Raid" }));
    expect(screen).toHaveSearchParams({ source: DROP_RECIPE_SOURCE.raid });
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText(countText(rows("enchanting", DROP_RECIPE_SORT.skill, { source: DROP_RECIPE_SOURCE.raid }).length))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Raid" }));
    expect(screen).toHaveSearchParams({});
    expect(await screen.findByText(countText(rows("enchanting").length))).toBeTruthy();
  });

  it("says why when the profession has no bind-on-pickup recipe, and clears the filter", async () => {
    await open(`${PAGE}?p=alchemy&trade=${DROP_RECIPE_TRADE.bindOnPickup}`);
    const message = emptyDropRecipesMessage(recipes, { profession: "alchemy", source: null, sort: DROP_RECIPE_SORT.skill, trade: DROP_RECIPE_TRADE.bindOnPickup });
    expect(await screen.findByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen).toHaveSearchParams({ p: "alchemy" });
    expect(await screen.findByText(countText(rows("alchemy").length))).toBeTruthy();
  });

  it("keeps the faction in the sheet, saved for the other pages", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Horde" }));
    expect(JSON.parse(getWowPlatform().storage.read(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}")).toMatchObject({ faction: FACTION.horde });
  });
});

describe("a card opened", () => {
  it("shows the mobs and the dungeons with the website's odds, and the recipe item", async () => {
    await open(`${PAGE}?source=${DROP_RECIPE_SOURCE.openWorld}`);
    const [withSpots] = rows("enchanting", DROP_RECIPE_SORT.skill, { source: DROP_RECIPE_SOURCE.openWorld });
    await fireEvent.press(card(withSpots.name));
    const where = screen.getAllByTestId(DROP_RECIPES_TEST_IDS.where)[0];
    expect(within(where).getByText(DROP_RECIPES_TEXT.openWorldHeading)).toBeTruthy();
    expect(within(where).getAllByText(new RegExp(`^${withSpots.targets[0].name.replace(/[-.()']/g, "\\$&")} \\(level`)).length).toBeGreaterThan(0);
    expect(screen.getByText(withSpots.item.name)).toBeTruthy();
  });

  it("lists a raid's bosses with their chance, and says when raids opened", async () => {
    await open(`${PAGE}?source=${DROP_RECIPE_SOURCE.raid}`);
    const [inRaid] = rows("enchanting", DROP_RECIPE_SORT.skill, { source: DROP_RECIPE_SOURCE.raid });
    await fireEvent.press(card(inRaid.name));
    const where = screen.getAllByTestId(DROP_RECIPES_TEST_IDS.where)[0];
    expect(within(where).getByText(DROP_RECIPES_TEXT.instanceHeading)).toBeTruthy();
    expect(within(where).getByText(RAID_NOTE)).toBeTruthy();
    expect(within(where).getAllByText(new RegExp(`^${inRaid.instanceDrops[0].name} · .*${inRaid.instanceDrops[0].chance}%`)).length).toBeGreaterThan(0);
  });

  it("says a random drop has no good farm spot", async () => {
    await open();
    const random = rows("enchanting").slice(0, FIRST_CARDS).find((recipe) => recipe.random && recipe.targets.length === 0 && recipe.instanceDrops.length === 0);
    if (!random?.random) throw new Error("none of the first enchanting recipes is a random drop only");
    await fireEvent.press(card(random.name));
    expect(screen.getByText(new RegExp(`any of ${random.random.mobs.toLocaleString("en-US")} kinds of mobs.*There's no good farm spot\\.$`))).toBeTruthy();
  });

  it("says a bind-on-pickup recipe can't be bought", async () => {
    await open(`${PAGE}?p=blacksmithing&trade=${DROP_RECIPE_TRADE.bindOnPickup}`);
    const [bop] = rows("blacksmithing", DROP_RECIPE_SORT.skill, { trade: DROP_RECIPE_TRADE.bindOnPickup });
    await fireEvent.press(card(bop.name));
    expect(screen.getByText(DROP_RECIPES_TEXT.bindOnPickup)).toBeTruthy();
    expect(screen.queryByRole("link", { name: DROP_RECIPES_TEXT.checkAuctionHouse })).toBeNull();
  });

  it("sends a tradeable one to the auction house on your faction's house", async () => {
    await open(`${PAGE}?p=blacksmithing&trade=${DROP_RECIPE_TRADE.auctionHouse}`);
    const [tradeable] = rows("blacksmithing", DROP_RECIPE_SORT.skill, { trade: DROP_RECIPE_TRADE.auctionHouse });
    await fireEvent.press(card(tradeable.name));
    await fireEvent.press(await screen.findByRole("link", { name: DROP_RECIPES_TEXT.checkAuctionHouse }));
    expect(await screen.findByTestId("wow-auction-house", HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: tradeable.item.name, house: "alliance" });
  });
});

describe("the selected character's recipes", () => {
  const ASK = "GET /wow/characters/test-character";
  const enchanter = (recipeIds: number[]) =>
    testCharacter({
      professions: { primaries: [{ id: 333, name: "Enchanting", skill: 225, max_skill: 300, recipes: recipeIds.map((id) => ({ id, name: "x" })) }], secondaries: [] },
    });

  it("points to the Character page with nobody selected", async () => {
    await open();
    expect(screen.getByText(DROP_RECIPES_MESSAGES.pickCharacter)).toBeTruthy();
    expect(screen.getByRole("link", { name: DROP_RECIPES_MESSAGES.pickCharacterLink })).toBeTruthy();
  });

  it("marks what they know, counts it, and keeps the recipe in the list", async () => {
    // Recipe id 4360 is Blizzard's row for spell 7766, Enchant Bracer - Minor Spirit (Formula: random drop).
    savePlayer({ characterSlug: "test-character" });
    serve({ [ASK]: () => ({ status: 200, data: enchanter([4360]) }) });
    await renderApp(PAGE);
    const enchanting = rows("enchanting");
    const knownRecipe = enchanting.find((recipe) => recipe.spell === 7766);
    if (!knownRecipe) throw new Error("Minor Spirit is not drop-only any more");
    expect(await screen.findByText(DROP_RECIPES_TEXT.countKnown(enchanting.length, 1, "Test Character"))).toBeTruthy();
    expect(screen.getByText(DROP_RECIPES_MESSAGES.knownReady("Test Character", "Enchanting", 225, 300))).toBeTruthy();
    expect(screen.getAllByTestId(DROP_RECIPES_TEST_IDS.knownChip, HIDDEN)).toHaveLength(1);
    expect(screen.getByRole("button", { name: new RegExp(`^${knownRecipe.name}, already known, where it drops\\.`) })).toBeTruthy();
  });

  it("says when the character hasn't learned the profession, and when Blizzard doesn't know them", async () => {
    savePlayer({ characterSlug: "test-character" });
    serve({ [ASK]: () => ({ status: 200, data: testCharacter() }) });
    await renderApp(PAGE);
    expect(await screen.findByText(DROP_RECIPES_MESSAGES.knownNotLearned("Test Character", "Enchanting"))).toBeTruthy();
    expect(screen.queryByTestId(DROP_RECIPES_TEST_IDS.knownChip, HIDDEN)).toBeNull();
  });

  it("offers Try again when the recipe id map can't be loaded, then marks the recipes", async () => {
    savePlayer({ characterSlug: "test-character" });
    serve({ [ASK]: () => ({ status: 200, data: enchanter([4360]) }) });
    const real = loaders.loadRecipeSpells;
    const load = jest.spyOn(loaders, "loadRecipeSpells");
    load.mockRejectedValueOnce(new Error("no file")).mockImplementation(real);
    await renderApp(PAGE);
    expect(await screen.findByText(DROP_RECIPES_TEXT.knownError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(DROP_RECIPES_MESSAGES.knownReady("Test Character", "Enchanting", 225, 300))).toBeTruthy();
    expect(screen.getAllByTestId(DROP_RECIPES_TEST_IDS.knownChip, HIDDEN)).toHaveLength(1);
    load.mockRestore();
  });

  it("offers Try again when Blizzard can't be asked, and the list is still there", async () => {
    savePlayer({ characterSlug: "test-character" });
    serve({ [ASK]: () => ({ status: 500, data: { detail: "down" } }) });
    await renderApp(PAGE);
    expect(await screen.findByText(DROP_RECIPES_TEXT.knownError)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByText(countText(rows("enchanting").length))).toBeTruthy();
  });
});
