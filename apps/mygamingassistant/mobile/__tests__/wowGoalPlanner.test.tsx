import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { GOAL_PLANNER_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadGoalFoodData } from "@mygamingassistant/api-client/wow/lib/goalPlanner/loadGoalFoodData";
import { parseStoredGoals } from "@mygamingassistant/api-client/wow/lib/goalPlanner/goalParams";
import { loadRecipeBook } from "@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import React from "react";
import { AccessibilityInfo, Dimensions } from "react-native";
import { router } from "expo-router";
import { GOAL_PLANNER_ANNOUNCE_DELAY_MS, GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_ID, GOAL_PLANNER_TEST_IDS as T } from "../src/constants/wowGoalPlanner";
import { MAP_TEST_IDS } from "../src/constants/wowMap";
import { store } from "../src/lib/store";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { renderApp } from "../test-support/renderApp";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));
// The real loaders, which a test can make fail or hang for one call.
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ ...jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData"), loadCraftingData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/goalPlanner/loadGoalFoodData", () => ({ loadGoalFoodData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/worldMap/loadWorldMap", () => ({ loadWorldMap: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook", () => ({ loadRecipeBook: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const SLOW = { timeout: 30_000 };
const PAGE = "/wow-forever/goal-planner";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const LINK = "?g=tailoring.40.150~cooking.0.75";
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const realCrafting = jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData as typeof loadCraftingData;
const realMap = jest.requireActual("@mygamingassistant/api-client/wow/worldMap/loadWorldMap").loadWorldMap as typeof loadWorldMap;
const realFood = jest.requireActual("@mygamingassistant/api-client/wow/lib/goalPlanner/loadGoalFoodData").loadGoalFoodData as typeof loadGoalFoodData;
const realBook = jest.requireActual("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook").loadRecipeBook as typeof loadRecipeBook;
const LINEN_PRICES = priceList([
  [2589, 50, "Linen Cloth"],
  [2320, 100, "Coarse Thread"],
  [2996, 200, "Bolt of Linen Cloth"],
]);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let restore = () => undefined as void;
let book: readonly RecipeEntry[];

const bolt = () => book.find((entry) => entry.name === "Bolt of Linen Cloth" && entry.profession === "tailoring") as RecipeEntry;
const cooked = () => book.find((entry) => entry.name === "Big Bear Steak" && entry.profession === "cooking") as RecipeEntry;
const stopTitles = () => screen.getAllByTestId(T.stopTitle, HIDDEN).map((node) => node.props.children as string);
const gold = () => within(screen.getByTestId(T.gold, HIDDEN));

async function open(path: string = PAGE, prices: FakeRoute = ok(LINEN_PRICES)) {
  serve({ [PRICES]: prices, [STATE]: ok(refreshState()) });
  await renderApp(path);
}

async function openPlan(path: string) {
  await open(path);
  await screen.findByTestId(T.summary, HIDDEN, SLOW);
}

beforeAll(async () => {
  book = await realBook();
});

beforeEach(() => {
  getWowPlatform().storage.remove(GOAL_PLANNER_STORAGE_KEY);
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  restore = swapArchive(memoryArchive());
  announce.mockClear();
  jest.mocked(scrollIntoView).mockClear();
  jest.mocked(loadCraftingData).mockReset().mockImplementation(realCrafting);
  jest.mocked(loadWorldMap).mockReset().mockImplementation(realMap);
  jest.mocked(loadRecipeBook).mockReset().mockImplementation(realBook);
  jest.mocked(loadGoalFoodData).mockReset().mockImplementation(realFood);
});
afterEach(() => restore());
afterAll(() => announce.mockRestore());

describe("opening the Goal planner", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    serve({ [PRICES]: ok(LINEN_PRICES), [STATE]: ok(refreshState()) });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Goal planner, One route and shopping list for your professions\./ }));
    expect(await screen.findByTestId(GOAL_PLANNER_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("asks for a profession or recipe before it works anything out, with every profession to add", async () => {
    await open();
    expect(await screen.findByText(GOAL_PLANNER_TEXT.subtitle)).toBeTruthy();
    expect(screen.getByTestId(T.empty)).toHaveTextContent(GOAL_PLANNER_TEXT.empty);
    expect(screen.getByText(GOAL_PLANNER_TEXT.startPrompt)).toBeTruthy();
    expect(screen.queryByTestId(T.strip)).toBeNull();
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    const added = within(screen.getByTestId(T.addProfession)).getAllByRole("button").map((button) => button.props.accessibilityLabel as string);
    expect(added).toEqual(["Add Alchemy", "Add Blacksmithing", "Add Enchanting", "Add Engineering", "Add Leatherworking", "Add Tailoring", "Add Cooking", "Add First Aid"]);
    expect(screen.getByRole("radio", { name: "Alliance" })).toBeTruthy();
  });

  it("starts from the goals saved on the phone when the link has none, and saves each change", async () => {
    writeStored(GOAL_PLANNER_STORAGE_KEY, { professions: [{ profession: "tailoring", current: 40, target: 150 }], recipes: [] });
    await openPlan(PAGE);
    expect(screen.getByLabelText("Tailoring skill now")).toHaveProp("value", "40");
    const field = screen.getByLabelText("Tailoring skill now");
    await fireEvent.changeText(field, "60");
    await fireEvent(field, "blur");
    expect(readStored(GOAL_PLANNER_STORAGE_KEY, parseStoredGoals, null)).toEqual({ professions: [{ profession: "tailoring", current: 60, target: 150 }], recipes: [] });
  });
});

describe("the goals", () => {
  it("add a profession (starting at your skill, 0 if not learned), leave the picker and put the route up", async () => {
    await open();
    await fireEvent.press(await screen.findByRole("button", { name: "Add Tailoring" }));
    expect(screen).toHaveSearchParams({ g: "tailoring.0.300" });
    expect(screen.getByTestId(`${T.goalCard}-tailoring`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add Tailoring" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Add / })).toHaveLength(7);
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
    expect(screen.queryByTestId(T.empty)).toBeNull();
  });

  it("change a skill when its field is left and a goal from the sheet, each kept in the link", async () => {
    await openPlan(`${PAGE}${LINK}`);
    const field = screen.getByLabelText("Tailoring skill now");
    await fireEvent.changeText(field, "55");
    expect(screen).toHaveSearchParams({ g: "tailoring.40.150~cooking.0.75" });
    await fireEvent(field, "blur");
    expect(screen).toHaveSearchParams({ g: "tailoring.55.150~cooking.0.75" });
    await fireEvent.press(screen.getByRole("button", { name: "Tailoring goal, 150 · Journeyman" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "225 · Expert" }));
    expect(screen).toHaveSearchParams({ g: "tailoring.55.225~cooking.0.75" });
    expect(screen.getByRole("button", { name: "Tailoring goal, 225 · Expert" })).toBeTruthy();
  });

  it("name the profession in every control, so eight cards don't read alike", async () => {
    await openPlan(`${PAGE}${LINK}`);
    for (const label of ["Tailoring", "Cooking"]) {
      const card = within(screen.getByTestId(`${T.goalCard}-${label.toLowerCase()}`));
      expect(card.getByLabelText(`${label} skill now`)).toBeTruthy();
      expect(card.getAllByRole("button").some((button) => String(button.props.accessibilityLabel).startsWith(`${label} goal, `))).toBe(true);
      expect(card.getByRole("button", { name: `Remove ${label}` })).toBeTruthy();
    }
  });

  it("say so on a card whose skill is already at the goal", async () => {
    await open(`${PAGE}?g=tailoring.230.225`);
    const card = await screen.findByTestId(`${T.goalCard}-tailoring`);
    expect(within(card).getByText("Tailoring is already at 230, so it has nothing to do.")).toBeTruthy();
    expect((await screen.findAllByText("Tailoring is already at 230, so it has nothing to do.", HIDDEN)).length).toBe(2);
  });

  it("take a profession off, which empties the route again", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getByRole("button", { name: "Remove Tailoring" }));
    expect(screen.queryByTestId(`${T.goalCard}-tailoring`)).toBeNull();
    expect(screen.getByTestId(T.empty)).toBeTruthy();
    expect(screen.queryByTestId(T.strip)).toBeNull();
    expect(screen.getByRole("button", { name: "Add Tailoring" })).toBeTruthy();
  });

  it("offer no profession to add once every one is on the plan", async () => {
    await open(`${PAGE}?g=alchemy.0.75~blacksmithing.0.75~enchanting.0.75~engineering.0.75~leatherworking.0.75~tailoring.0.75~cooking.0.75~firstaid.0.75`);
    expect(await screen.findByTestId(`${T.goalCard}-firstaid`)).toBeTruthy();
    expect(screen.queryByTestId(T.addProfession)).toBeNull();
  });
});

describe("the recipes", () => {
  it("search by name, list the first few with their skill and an icon, and add one as a chip", async () => {
    await open(PAGE);
    await fireEvent.changeText(await screen.findByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel), "Bolt of");
    const results = await screen.findAllByTestId(T.recipeResult);
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(8);
    for (const result of results) expect(within(result).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const first = screen.getByRole("button", { name: `Bolt of Linen Cloth, Tailoring ${bolt().skill}` });
    await fireEvent.press(first);
    expect(screen).toHaveSearchParams({ g: "", r: bolt().key });
    const chip = within(screen.getByTestId(T.recipeChip));
    expect(chip.getByText("Bolt of Linen Cloth")).toBeTruthy();
    // Added: the same spoken name, now unavailable.
    const again = screen.getByRole("button", { name: `Bolt of Linen Cloth, Tailoring ${bolt().skill}` });
    expect(again.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole("button", { name: "Remove Bolt of Linen Cloth" }));
    expect(screen.queryByTestId(T.recipeChip)).toBeNull();
    expect(screen).toHaveSearchParams({ g: "" });
  });

  it("say the recipe list is loading in the search box, and turn it into the usual hint when it is in", async () => {
    let release = () => undefined as void;
    jest.mocked(loadRecipeBook).mockImplementation(() => new Promise((resolve) => { release = () => resolve(book); }));
    await open(PAGE);
    const box = await screen.findByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel);
    expect(box).toHaveProp("placeholder", GOAL_PLANNER_TEXT.recipesLoading);
    expect(box).toHaveProp("accessibilityHint", GOAL_PLANNER_TEXT.recipesLoading);
    expect(box).toHaveProp("editable", false);
    await act(async () => release());
    await waitFor(() => expect(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel)).toHaveProp("placeholder", GOAL_PLANNER_TEXT.recipeSearchPlaceholder));
    expect(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel).props.accessibilityHint).toBeUndefined();
    expect(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel)).toHaveProp("editable", true);
  });

  it("say when nothing matches, and clear the search", async () => {
    await open(PAGE);
    await fireEvent.changeText(await screen.findByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel), "zzzqqq");
    expect(await screen.findByText(GOAL_PLANNER_TEXT.recipeNoMatch)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.queryByText(GOAL_PLANNER_TEXT.recipeNoMatch)).toBeNull();
  });

  it("read out how many recipes match once something is typed, and say when none do", async () => {
    const recipeSaid = () => announce.mock.calls.map(([message]) => message).filter((message) => /recipes? match|No recipe/.test(message));
    await open(PAGE);
    const box = await screen.findByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel);
    expect(recipeSaid()).toEqual([]);
    await fireEvent.changeText(box, "Bolt of");
    const shown = (await screen.findAllByTestId(T.recipeResult)).length;
    await waitFor(() => expect(recipeSaid()).toEqual([GOAL_PLANNER_MESSAGES.recipeMatches(shown)]));
    await fireEvent.changeText(box, "zzzqqq");
    await waitFor(() => expect(recipeSaid()).toEqual([GOAL_PLANNER_MESSAGES.recipeMatches(shown), GOAL_PLANNER_TEXT.recipeNoMatch]));
  });

  it("keep a recipe on the route's goals with its profession's skill gap in the notes", async () => {
    await openPlan(`${PAGE}?g=tailoring.0.75&r=${bolt().key},${cooked().key}`);
    expect(screen.getAllByTestId(T.recipeChip)).toHaveLength(2);
    expect(screen.getAllByText(/Big Bear Steak needs Cooking \d+, but Cooking isn't one of your goals\./, HIDDEN).length).toBe(1);
  });

  it("have no duplicate keys among its chips, results and rows", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await openPlan(`${PAGE}${LINK}&r=${bolt().key},${cooked().key}`);
      await fireEvent.changeText(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel), "Bolt");
      await screen.findAllByTestId(T.recipeResult);
      expect(error.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

describe("a link the planner can't fully read", () => {
  it("says how many profession goals and recipes it left out", async () => {
    await open(`${PAGE}?g=tailoring.40.150~mining.1.300~tailoring.1.75&r=${bolt().key},junk`);
    expect(await screen.findByText("This link had 2 profession goals and 1 recipe the planner couldn't read, so they were left out.")).toBeTruthy();
    expect(screen.getByTestId(`${T.goalCard}-tailoring`)).toBeTruthy();
    expect(screen.getAllByTestId(/^wow-goal-card-/)).toHaveLength(1);
  });

  it("says so for a recipe the recipe list doesn't have, once the list is in", async () => {
    await open(`${PAGE}?g=tailoring.40.150&r=tailoring:99999999`);
    expect(await screen.findByText("1 recipe you picked isn't in the recipe list, so it was left out.")).toBeTruthy();
    expect(screen.queryByTestId(T.recipeChip)).toBeNull();
  });

  it("says nothing about a link that reads whole", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150&r=${bolt().key}`);
    expect(screen.queryByTestId(T.linkNote)).toBeNull();
  });
});

describe("the route", () => {
  it("shows the one outline while it loads, then the totals, notes, trips in order and the shopping list", async () => {
    const held: (() => void)[] = [];
    jest.mocked(loadCraftingData).mockImplementation((profession) => new Promise((resolve) => { held.push(() => resolve(realCrafting(profession))); }));
    await open(`${PAGE}?g=tailoring.40.150`);
    expect(await screen.findByTestId(T.skeleton, HIDDEN)).toBeTruthy();
    // The totals strip has its place held too, outside the one loading region.
    expect(screen.getByTestId(T.stripSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(T.strip)).toBeNull();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.getByRole("progressbar")).toHaveProp("accessibilityLabel", GOAL_PLANNER_MESSAGES.loadingPlan);
    await act(async () => held.forEach((release) => release()));
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(screen.queryByTestId(T.stripSkeleton, HIDDEN)).toBeNull();
    expect(screen.getByTestId(T.strip)).toBeTruthy();
  });

  it("numbers the stops straight through every trip, each with its leg, an icon, its place and a map link", async () => {
    await openPlan(`${PAGE}${LINK}&r=${bolt().key},${cooked().key}`);
    expect(stopTitles()).toEqual(["Buy materials at the auction house", "Learn Cooking", "Get Recipe: Big Bear Steak", "Train Journeyman Tailoring"]);
    expect(screen.getAllByTestId(T.phase, HIDDEN)).toHaveLength(2);
    const stops = screen.getAllByTestId(T.stop, HIDDEN);
    expect(stops.map((stop) => within(stop).getByText(/^\d+\.$/, HIDDEN).props.children)).toEqual(["1.", "2.", "3.", "4."]);
    for (const stop of stops) {
      expect(within(stop).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
      expect(within(stop).getByRole("link", { name: /^Show on map: / })).toBeTruthy();
    }
  });

  it("says each leg and its place and price, and folds the trainer recipes under a count", async () => {
    await openPlan(`${PAGE}${LINK}&r=${cooked().key}`);
    const stops = screen.getAllByTestId(T.stop, HIDDEN);
    const train = stops.find((stop) => within(stop).queryByText("Train Journeyman Tailoring", HIDDEN)) as (typeof stops)[number];
    expect(within(train).getByText(/^about \d+ min · /, HIDDEN)).toBeTruthy();
    const taught = screen.getByTestId(T.taught, HIDDEN);
    const toggle = within(taught).getByRole("button", { name: /^\d+ recipes? to learn here$/ });
    expect(within(taught).queryByTestId(/^game-icon/, HIDDEN)).toBeNull();
    await fireEvent.press(toggle);
    expect(within(taught).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
  });

  it("opens the World Map on the stop's place from its link", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getAllByRole("link", { name: /^Show on map: Train Journeyman Tailoring/ })[0]);
    expect(await screen.findByTestId(MAP_TEST_IDS.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(expect.objectContaining({ to: expect.stringMatching(/^(npc|place|pt):/) }));
  });

  it("lists crafting rows and shopping lines with icons, and folds the shopping list away", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    const rows = screen.getAllByTestId(T.craftRow, HIDDEN);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of [...rows, ...screen.getAllByTestId(T.shoppingRow, HIDDEN)]) expect(within(row).queryAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const count = screen.getAllByTestId(T.shoppingRow, HIDDEN).length;
    expect(screen.getByTestId(`${T.shopping}-summary`, HIDDEN)).toHaveTextContent(GOAL_PLANNER_MESSAGES.shoppingCount(count));
    await fireEvent.press(screen.getByRole("button", { name: `${GOAL_PLANNER_TEXT.shoppingHeading}, ${count}` }));
    expect(screen.queryAllByTestId(T.shoppingRow, HIDDEN)).toHaveLength(0);
  });

  it("puts the totals under the fields too, and scrolls to the route from them", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    const strip = screen.getByTestId(T.strip);
    expect(strip.props.accessibilityLabel).toMatch(/^Your route: Gold .+ · Travel about \d+ min · \d+ crafts$/);
    expect(strip.props.accessibilityLabel).toContain(within(screen.getByTestId(T.travel, HIDDEN)).getAllByText(/^about \d+ min$/, HIDDEN)[0].props.children);
    await fireEvent.press(strip);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("re-plans for the other faction's trainers", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    const places = () => screen.getAllByTestId(T.stop, HIDDEN).map((stop) => within(stop).getAllByText(/ · /, HIDDEN).map((node) => node.props.children).join("|"));
    const alliance = places();
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await waitFor(() => expect(places()).not.toEqual(alliance));
  });
});

describe("at large text sizes", () => {
  interface Styled {
    props: Record<string, unknown>;
  }
  const directionOf = (node: Styled): string | undefined =>
    ([node.props.style].flat(Infinity) as ({ flexDirection?: string } | null)[]).find((style) => style?.flexDirection)?.flexDirection;
  async function directionsAt(fontScale: number) {
    const before = Dimensions.get("window");
    Dimensions.set({ window: { ...before, fontScale } });
    try {
      await openPlan(`${PAGE}?g=tailoring.40.150`);
      const stop = screen.getAllByTestId(T.stop, HIDDEN)[0];
      return {
        row: directionOf(screen.getAllByTestId(T.craftRow, HIDDEN)[0]),
        material: directionOf(screen.getAllByTestId(T.shoppingRow, HIDDEN)[0]),
        stop: directionOf(within(stop).getByText(GOAL_PLANNER_MESSAGES.stopNumber(1), HIDDEN).parent?.parent as Styled),
      };
    } finally {
      Dimensions.set({ window: before });
    }
  }

  it("keeps the number, icon and text of a stop and the cost of a line side by side at normal size", async () => {
    expect(await directionsAt(1)).toEqual({ row: "row", material: "row", stop: "row" });
  });

  it("stacks them so the text has the card's whole width at large text", async () => {
    expect(await directionsAt(2)).toEqual({ row: "column", material: "column", stop: "column" });
  });
});

describe("the add-profession chips at large text", () => {
  async function chipDirection(fontScale: number) {
    const before = Dimensions.get("window");
    Dimensions.set({ window: { ...before, fontScale } });
    try {
      await open(PAGE);
      const chips = await screen.findByTestId(T.addChips);
      return ([chips.props.style].flat(Infinity) as ({ flexDirection?: string } | null)[]).find((style) => style?.flexDirection)?.flexDirection;
    } finally {
      Dimensions.set({ window: before });
    }
  }

  it.each([[1, "row"], [2, "column"]])("at font scale %s lay out as a %s (a line each, full width, at large text)", async (fontScale, direction) => {
    expect(await chipDirection(fontScale)).toBe(direction);
  });
});

describe("keeping the route while an edit is worked out", () => {
  it("shows the last route with a note, not the outline, while a new profession's file loads", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    const before = screen.getByTestId(T.strip).props.accessibilityLabel;
    const held: (() => void)[] = [];
    jest.mocked(loadCraftingData).mockImplementation((profession) => new Promise((resolve) => { held.push(() => resolve(realCrafting(profession))); }));
    await fireEvent.press(screen.getByRole("button", { name: "Add Engineering" }));
    expect(await screen.findByTestId(T.updating, HIDDEN)).toHaveTextContent(GOAL_PLANNER_MESSAGES.updating);
    await waitFor(() => expect(announce).toHaveBeenCalledWith(GOAL_PLANNER_MESSAGES.updating, { queue: true }));
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(screen.getByTestId(T.summary, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(T.strip).props.accessibilityLabel).toBe(before);
    await act(async () => held.forEach((release) => release()));
    await waitFor(() => expect(screen.queryByTestId(T.updating, HIDDEN)).toBeNull(), SLOW);
    expect(screen.getByTestId(T.strip).props.accessibilityLabel).not.toBe(before);
  });
});

describe("reading it out", () => {
  const said = () => announce.mock.calls.map(([message]) => message).filter((message) => message.includes(" · Travel "));

  it("reads an edit with the new totals once, and nothing for the plan that opened", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getByRole("button", { name: "Add Cooking" }));
    await waitFor(() => expect(said().length).toBeGreaterThan(0), SLOW);
    expect(said()).toEqual([expect.stringMatching(/^Added Cooking\. Gold .+ · Travel about \d+ min · \d+ crafts$/)]);
    expect(announce).toHaveBeenLastCalledWith(said()[0], { queue: true });
  });

  it("doesn't read the edit again when the totals change for another reason", async () => {
    let fail = true;
    await open(`${PAGE}?g=tailoring.40.150`, () => (fail ? { status: 500, data: null } : { status: 200, data: LINEN_PRICES }));
    await screen.findByTestId(T.summary, HIDDEN, SLOW);
    await fireEvent.press(screen.getByRole("button", { name: "Add Cooking" }));
    await waitFor(() => expect(said().length).toBe(1), SLOW);
    const before = screen.getByTestId(T.strip).props.accessibilityLabel;
    fail = false;
    await fireEvent.press(within(screen.getByTestId(T.gold, HIDDEN)).getByTestId(T.pricesRetry, HIDDEN));
    await waitFor(() => expect(screen.getByTestId(T.strip).props.accessibilityLabel).not.toBe(before), SLOW);
    await waitFor(() => expect(screen.queryByTestId(T.updating, HIDDEN)).toBeNull(), SLOW);
    expect(said()).toHaveLength(1);
  });

  it("reads a faction switch as an edit of its own, once, with the new totals", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await waitFor(() => expect(said().length).toBeGreaterThan(0), SLOW);
    await waitFor(() => expect(screen.queryByTestId(T.updating, HIDDEN)).toBeNull(), SLOW);
    expect(said()).toEqual([expect.stringMatching(/^Switched to Horde\. Gold .+ · Travel about \d+ min · \d+ crafts$/)]);
    expect(said()[0]).toBe(`Switched to Horde. ${(screen.getByTestId(T.strip).props.accessibilityLabel as string).replace("Your route: ", "")}`);
  });

  it("never reads the totals of the plan before an edit that is still being worked out, then reads the new ones once", async () => {
    // The re-plan runs from a deferred copy of the goals; hold it back as it is on a slow phone.
    const real = React.useDeferredValue;
    let held = false;
    let frozen: unknown;
    let release = () => undefined as void;
    const spy = jest.spyOn(React, "useDeferredValue").mockImplementation((value) => {
      const deferred = real(value);
      if (typeof value !== "object" || value === null || !("professions" in value)) return deferred;
      const [, tick] = React.useState(0);
      React.useEffect(() => {
        release = () => {
          held = false;
          tick((n) => n + 1);
        };
      }, []);
      if (!held) frozen = value;
      return (held ? frozen : value) as typeof value;
    });
    try {
      await openPlan(`${PAGE}?g=tailoring.40.150`);
      const oldTotals = (screen.getByTestId(T.strip).props.accessibilityLabel as string).replace("Your route: ", "");
      held = true;
      await fireEvent.press(screen.getByRole("button", { name: "Add Cooking" }));
      await act(async () => jest.advanceTimersByTimeAsync(GOAL_PLANNER_ANNOUNCE_DELAY_MS + 300));
      expect(said()).toEqual([]);
      expect((screen.getByTestId(T.strip).props.accessibilityLabel as string).replace("Your route: ", "")).toBe(oldTotals);
      await act(async () => release());
      await waitFor(() => expect(said().length).toBeGreaterThan(0), SLOW);
      const newTotals = (screen.getByTestId(T.strip).props.accessibilityLabel as string).replace("Your route: ", "");
      expect(newTotals).not.toBe(oldTotals);
      expect(said()).toEqual([`Added Cooking. ${newTotals}`]);
    } finally {
      spy.mockRestore();
    }
  });

  it("reads nothing for choosing the goal a profession already has", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getByRole("button", { name: "Tailoring goal, 150 · Journeyman" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "150 · Journeyman" }));
    await act(async () => undefined);
    expect(announce.mock.calls.map(([message]) => message).filter((message) => message.startsWith("Changed"))).toEqual([]);
  });

  it("reads Removed, not Changed, for a profession taken off while its skill is still being typed", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    // Typed, not yet left: Remove keeps the field focused, and the field hands its number over as its card goes away.
    await fireEvent.changeText(screen.getByLabelText("Tailoring skill now"), "55");
    await fireEvent.press(screen.getByRole("button", { name: "Remove Tailoring" }));
    await waitFor(() => expect(announce).toHaveBeenCalledWith("Removed Tailoring", { queue: true }));
    expect(screen.queryByTestId(`${T.goalCard}-tailoring`)).toBeNull();
    expect(announce.mock.calls.map(([message]) => message).filter((message) => message.startsWith("Changed"))).toEqual([]);
    expect(readStored(GOAL_PLANNER_STORAGE_KEY, parseStoredGoals, null)).toEqual({ professions: [], recipes: [] });
  });

  it("reads a removal with no totals once nothing is left to total", async () => {
    await openPlan(`${PAGE}?g=tailoring.40.150`);
    await fireEvent.press(screen.getByRole("button", { name: "Remove Tailoring" }));
    await waitFor(() => expect(announce).toHaveBeenCalledWith("Removed Tailoring", { queue: true }));
    expect(said()).toEqual([]);
  });
});

describe("when something doesn't load", () => {
  it("retries the crafting files in place", async () => {
    jest.mocked(loadCraftingData).mockRejectedValue(new Error("offline"));
    await open(`${PAGE}?g=tailoring.40.150`);
    const error = await screen.findByTestId(T.error, HIDDEN, SLOW);
    expect(within(error).getByText(GOAL_PLANNER_TEXT.loadError)).toBeTruthy();
    expect(screen.queryByTestId(T.summary, HIDDEN)).toBeNull();
    jest.mocked(loadCraftingData).mockImplementation(realCrafting);
    await fireEvent.press(within(error).getByRole("button", { name: GOAL_PLANNER_MESSAGES.retry }));
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
    expect(screen.queryByTestId(T.error, HIDDEN)).toBeNull();
  });

  it("shows a retry of the crafting files as busy, and ignores a second tap while it runs", async () => {
    jest.mocked(loadCraftingData).mockRejectedValue(new Error("offline"));
    await open(`${PAGE}?g=tailoring.40.150`);
    const error = await screen.findByTestId(T.error, HIDDEN, SLOW);
    const release: (() => void)[] = [];
    jest.mocked(loadCraftingData).mockReset().mockImplementation((profession) => new Promise((resolve) => { release.push(() => resolve(realCrafting(profession))); }));
    await fireEvent.press(within(error).getByRole("button", { name: GOAL_PLANNER_MESSAGES.retry }));
    const busy = await within(screen.getByTestId(T.error, HIDDEN)).findByRole("button", { name: GOAL_PLANNER_MESSAGES.retrying });
    expect(busy.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(busy);
    expect(jest.mocked(loadCraftingData)).toHaveBeenCalledTimes(1);
    await act(async () => release.forEach((go) => go()));
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
    expect(screen.queryByTestId(T.error, HIDDEN)).toBeNull();
  });

  it("retries the food data in place, showing the outline while it loads again", async () => {
    jest.mocked(loadGoalFoodData).mockRejectedValueOnce(new Error("offline"));
    await open(`${PAGE}?g=tailoring.40.150`);
    const error = await screen.findByTestId(T.error, HIDDEN, SLOW);
    let release = () => undefined as void;
    jest.mocked(loadGoalFoodData).mockImplementation(() => new Promise((resolve) => { release = () => resolve(realFood()); }));
    await fireEvent.press(within(error).getByRole("button", { name: GOAL_PLANNER_MESSAGES.retry }));
    await waitFor(() => expect(screen.queryByTestId(T.error, HIDDEN)).toBeNull());
    expect(screen.getByTestId(T.skeleton, HIDDEN)).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
  });

  it("retries the World Map in place", async () => {
    jest.mocked(loadWorldMap).mockRejectedValueOnce(new Error("offline"));
    await open(`${PAGE}?g=tailoring.40.150`);
    const error = await screen.findByTestId(T.error, HIDDEN, SLOW);
    await fireEvent.press(within(error).getByRole("button", { name: GOAL_PLANNER_MESSAGES.retry }));
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
  });

  it("retries the recipe list in its own section, and in the route when a recipe is wanted", async () => {
    jest.mocked(loadRecipeBook).mockRejectedValueOnce(new Error("offline"));
    await open(`${PAGE}?g=tailoring.40.150&r=${bolt().key}`);
    const here = await screen.findByTestId(T.recipeError, HIDDEN, SLOW);
    expect(within(here).getByText(GOAL_PLANNER_TEXT.recipeLoadError)).toBeTruthy();
    expect(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel)).toHaveProp("editable", false);
    expect(within(screen.getByTestId(T.error, HIDDEN)).getByText(GOAL_PLANNER_TEXT.loadError)).toBeTruthy();
    await fireEvent.press(within(here).getByRole("button", { name: GOAL_PLANNER_MESSAGES.retry }));
    expect(await screen.findByTestId(T.summary, HIDDEN, SLOW)).toBeTruthy();
    expect(screen.queryByTestId(T.recipeError, HIDDEN)).toBeNull();
    expect(screen.getByLabelText(GOAL_PLANNER_TEXT.recipeSearchLabel)).toHaveProp("editable", true);
  });

  it("still plans without prices, says why in the gold, and reads them again on request", async () => {
    let fail = true;
    await open(`${PAGE}?g=tailoring.40.150`, () => (fail ? { status: 500, data: null } : { status: 200, data: LINEN_PRICES }));
    await screen.findByTestId(T.summary, HIDDEN, SLOW);
    expect(gold().getByText("—")).toBeTruthy();
    expect(gold().getByText("Auction prices didn't load")).toBeTruthy();
    expect(screen.getByTestId(T.strip).props.accessibilityLabel).toContain("Gold —");
    fail = false;
    await fireEvent.press(within(screen.getByTestId(T.gold, HIDDEN)).getByTestId(T.pricesRetry, HIDDEN));
    await waitFor(() => expect(screen.queryByTestId(T.pricesRetry, HIDDEN)).toBeNull(), SLOW);
    expect(gold().queryByText("—")).toBeNull();
  });
});
