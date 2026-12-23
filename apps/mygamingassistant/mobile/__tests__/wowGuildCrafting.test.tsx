import { GUILD_LOAD_PROBLEM, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_RATE_WINDOW_SECONDS } from "@mygamingassistant/api-client/wow/data/guild/guildRateLimitConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import {
  RECIPE_QUERY_MAX_LENGTH,
  RECIPE_SEARCH_COPY,
  RECIPE_SEARCH_DEBOUNCE_MS,
  RECIPE_SEARCH_PROBLEM,
  RECIPE_SKELETON_ROWS,
} from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { loadRecipeBook } from "@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook";
import type { GuildRecipeSearch } from "@mygamingassistant/api-client/wow/types/guild/guildRecipeSearch";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { baseApi } from "@platform/core/store/baseApi";
import { spacing } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, ScrollView, StyleSheet } from "react-native";
import { GUILD_STALE_OPACITY, GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { store } from "../src/lib/store";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";
import { testGuild, testGuildCrafter, testGuildRecipe } from "../test-support/wowGuildFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real book by default (a test that needs the load to fail or wait says so); counted, so a screen that loads it too early is caught.
jest.mock("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook", () => ({ loadRecipeBook: jest.fn() }));

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const CRAFTING = `${PAGE}?tab=crafting`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const RECIPES = `GET /wow/guilds/${GUILD_SLUG}/recipes`;
const HIDDEN = { includeHiddenElements: true };
const never: FakeRoute = () => new Promise(() => undefined);
const load = jest.mocked(loadRecipeBook);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const said = () => announce.mock.calls.map(([message]) => message).filter((message) => message.includes("recipe") || message.includes("Lots of searches"));

const LINEN = testGuildRecipe({ crafters: [testGuildCrafter(2, { skill: 300, max_skill: 300 }), testGuildCrafter(1, { class_name: "Warrior" }), testGuildCrafter(3, { class_name: null, skill: null, max_skill: null })] });
const SHIRT = testGuildRecipe({ id: 3915, name: "Brown Linen Shirt", crafters: [testGuildCrafter(4, { class_name: "Priest", skill: 40, max_skill: 75 })] });
const UNKNOWN = testGuildRecipe({ id: 999001, name: "Test Recipe Without Data", crafters: [testGuildCrafter(5)] });
const answer = (query: string, recipes: GuildRecipeSearch["recipes"], truncated = false): GuildRecipeSearch => ({ query, recipes, truncated });
const ok = (data: unknown) => () => ({ status: 200, data });

/** The line above the matches: "2 recipes matching …", "First 25 recipes matching …". */
const COUNT = /^(First )?\d[\d,]* recipes? matching/;
const box = () => screen.getByLabelText(RECIPE_SEARCH_COPY.fieldLabel);
// Hidden from a screen reader (it changes with every key), so found past that.
const counter = () => screen.getByTestId("character-counter", HIDDEN);
const cards = () => screen.getAllByTestId(GUILD_TEST_IDS.recipe);
const settle = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** Types into the box and lets the debounce pass, so the search is sent. */
async function search(text: string) {
  await fireEvent.changeText(box(), text);
  await settle(RECIPE_SEARCH_DEBOUNCE_MS);
}

async function openCrafting(routes: Record<string, FakeRoute> = {}, url = CRAFTING) {
  const sent = serve({ [ASK]: ok(testGuild()), ...routes });
  await renderApp(url);
  await screen.findByTestId(GUILD_TEST_IDS.crafting);
  return sent;
}
const recipeRequests = (sent: ReturnType<typeof serve>) => sent.filter((request) => request.route === RECIPES);

beforeAll(() => configureWowPlatform(phoneWowPlatform));

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  const real = jest.requireActual<{ loadRecipeBook: () => Promise<readonly RecipeEntry[]> }>("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook");
  load.mockReset();
  load.mockImplementation(real.loadRecipeBook);
});

describe("the Who can craft? tab", () => {
  it("opens on the search box, what to type and 0 / 60, sending and loading nothing until something is typed", async () => {
    const sent = await openCrafting();
    expect(box().props.maxLength).toBe(RECIPE_QUERY_MAX_LENGTH);
    expect(screen.getByPlaceholderText(RECIPE_SEARCH_COPY.placeholder)).toBeTruthy();
    expect(screen.getByText(RECIPE_SEARCH_COPY.hint)).toBeTruthy();
    expect(counter()).toHaveTextContent("0 / 60");
    expect(screen.getByLabelText(RECIPE_SEARCH_COPY.searchLabel).props.accessibilityRole).toBe("search");
    expect(screen.getByRole("tab", { name: "Who can craft?" }).props.accessibilityState.selected).toBe(true);
    expect(recipeRequests(sent)).toHaveLength(0);
    expect(load).not.toHaveBeenCalled();
  });

  it("counts what is typed against the limit, and sends nothing for one letter", async () => {
    const sent = await openCrafting();
    await search("l");
    expect(counter()).toHaveTextContent("1 / 60");
    expect(recipeRequests(sent)).toHaveLength(0);
    expect(screen.queryByTestId(GUILD_TEST_IDS.recipeSkeleton, HIDDEN)).toBeNull();
  });

  it("searches once typing pauses, showing the matches' outline meanwhile, then the count and a card per recipe", async () => {
    let reply: (value: { status: number; data: GuildRecipeSearch }) => void = () => undefined;
    const sent = await openCrafting({ [RECIPES]: () => new Promise((resolve) => (reply = resolve)) });
    await fireEvent.changeText(box(), "lin");
    await fireEvent.changeText(box(), "linen");
    await settle(RECIPE_SEARCH_DEBOUNCE_MS - 1);
    expect(recipeRequests(sent)).toHaveLength(0);
    await settle(1);
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.recipeSkeleton, HIDDEN)).toHaveLength(RECIPE_SKELETON_ROWS);
    expect(screen.getByRole("progressbar", { name: RECIPE_SEARCH_COPY.searching })).toBeBusy();
    expect(recipeRequests(sent)).toEqual([expect.objectContaining({ params: { q: "linen" } })]);
    expect(screen).toHaveSearchParams({ tab: "crafting", recipe: "linen" });
    await act(async () => reply({ status: 200, data: answer("linen", [LINEN, SHIRT]) }));
    expect(await screen.findByText('2 recipes matching "linen"')).toBeTruthy();
    expect(cards()).toHaveLength(2);
    expect(screen.queryByTestId(GUILD_TEST_IDS.recipeSkeleton, HIDDEN)).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shows each recipe with its profession, then only its best crafter, with the class and skill", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN, SHIRT])) });
    await search("linen");
    await screen.findByText('2 recipes matching "linen"');
    const [bolt, shirt] = cards();
    expect(within(bolt).getByText("Bolt of Linen Cloth")).toBeTruthy();
    expect(within(bolt).getByRole("link", { name: "Tailoring" })).toBeTruthy();
    expect(within(bolt).getAllByTestId(GUILD_TEST_IDS.crafter)).toHaveLength(1);
    const best = within(bolt).getByRole("link", { name: "Test Character 2, Mage, skill 300 of 300" });
    expect(within(best).getByText("Test Character 2")).toBeTruthy();
    expect(within(best).getByText("Mage")).toBeTruthy();
    expect(within(best).getByText("300 / 300")).toBeTruthy();
    expect(within(shirt).getByRole("link", { name: "Test Character 4, Priest, skill 40 of 75" })).toBeTruthy();
    expect(within(shirt).queryByRole("button")).toBeNull();
  });

  it("opens the rest of a recipe's crafters and folds them again, each in its own card", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN, SHIRT])) });
    await search("linen");
    await screen.findByText('2 recipes matching "linen"');
    const [bolt] = cards();
    const more = within(bolt).getByRole("button", { name: RECIPE_SEARCH_COPY.showMore(2) });
    expect(more.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(more);
    expect(within(cards()[0]).getAllByTestId(GUILD_TEST_IDS.crafter).map((row) => within(row).getAllByText(/^Test Character \d$/)[0].props.children)).toEqual(["Test Character 2", "Test Character 1", "Test Character 3"]);
    expect(within(cards()[1]).getAllByTestId(GUILD_TEST_IDS.crafter)).toHaveLength(1);
    // A crafter with no class or skill shows just the name.
    expect(within(cards()[0]).getByRole("link", { name: "Test Character 3" })).toBeTruthy();
    await fireEvent.press(within(cards()[0]).getByRole("button", { name: "Show fewer" }));
    expect(within(cards()[0]).getAllByTestId(GUILD_TEST_IDS.crafter)).toHaveLength(1);
  });

  it("opens the member's character from the crafter's row", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    const [bolt] = cards();
    await fireEvent.press(within(bolt).getByRole("link", { name: "Test Character 2, Mage, skill 300 of 300" }));
    expect(screen).toHavePathname("/wow-forever/character/test-character-2");
  });

  it("opens the recipe on the Recipes screen once the recipe book is in, and its profession's guide", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await fireEvent.press(await screen.findByRole("link", { name: "Bolt of Linen Cloth" }));
    expect(screen).toHavePathname("/wow-forever/recipes");
    expect(screen).toHaveSearchParams({ q: "Bolt of Linen Cloth", p: "tailoring" });
  });

  it("opens the profession's guide from its tag", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await fireEvent.press(within(cards()[0]).getByRole("link", { name: "Tailoring" }));
    expect(screen).toHavePathname("/wow-forever/professions");
    expect(screen).toHaveSearchParams({ p: "tailoring" });
  });

  it("keeps a recipe our data doesn't have as plain text, beside its profession", async () => {
    await openCrafting({ [RECIPES]: ok(answer("test", [UNKNOWN])) });
    await search("test");
    await screen.findByText('1 recipe matching "test"');
    expect(within(cards()[0]).getByText("Test Recipe Without Data")).toBeTruthy();
    expect(within(cards()[0]).queryByRole("link", { name: "Test Recipe Without Data" })).toBeNull();
  });

  it("says the matches were cut short, so the reader types more of the name", async () => {
    await openCrafting({ [RECIPES]: ok(answer("lin", [LINEN, SHIRT], true)) });
    await search("lin");
    expect(await screen.findByText('First 2 recipes matching "lin" — type more of the name to narrow it down')).toBeTruthy();
  });

  it("says nobody knows it, and the box above clears the search", async () => {
    await openCrafting({ [RECIPES]: ok(answer("zzz", [])) });
    await search("zzz");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.none("zzz"))).toBeTruthy();
    expect(screen.queryByText(COUNT)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    await settle(RECIPE_SEARCH_DEBOUNCE_MS);
    expect(box().props.value).toBe("");
    expect(screen.queryByText(RECIPE_SEARCH_COPY.none("zzz"))).toBeNull();
    expect(screen).toHaveSearchParams({ tab: "crafting" });
  });

  it("keeps the last matches, dimmed, while the next search runs, with no outline in between", async () => {
    let second: (value: { status: number; data: GuildRecipeSearch }) => void = () => undefined;
    await openCrafting({ [RECIPES]: (_body, params) => (params.q === "linen" ? { status: 200, data: answer("linen", [LINEN]) } : new Promise((resolve) => (second = resolve))) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await search("linen shirt");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.searching)).toBeTruthy();
    expect(cards()).toHaveLength(1);
    expect(StyleSheet.flatten(cards()[0].props.style).opacity).toBe(GUILD_STALE_OPACITY);
    expect(screen.queryByTestId(GUILD_TEST_IDS.recipeSkeleton, HIDDEN)).toBeNull();
    await act(async () => second({ status: 200, data: answer("linen shirt", [SHIRT]) }));
    expect(await screen.findByText('1 recipe matching "linen shirt"')).toBeTruthy();
    expect(StyleSheet.flatten(cards()[0].props.style).opacity).toBe(1);
    expect(within(cards()[0]).getByText("Brown Linen Shirt")).toBeTruthy();
  });

  it("does not bring back the matches of an earlier search under a new one, after a clear", async () => {
    await openCrafting({ [RECIPES]: (_body, params) => (params.q === "linen" ? { status: 200, data: answer("linen", [LINEN]) } : never(_body, params)) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await search("");
    await search("potion");
    expect(await screen.findAllByTestId(GUILD_TEST_IDS.recipeSkeleton, HIDDEN)).toHaveLength(RECIPE_SKELETON_ROWS);
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.recipe)).toHaveLength(0);
  });

  it("does not list the matches of a search that was cleared", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    await settle(RECIPE_SEARCH_DEBOUNCE_MS);
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.recipe)).toHaveLength(0);
    expect(screen.queryByText(COUNT)).toBeNull();
  });
});

describe("a link's search", () => {
  it("opens the tab with the words in the box and searches them with nothing typed", async () => {
    const sent = await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) }, `${PAGE}?recipe=linen`);
    expect(await screen.findByText('1 recipe matching "linen"')).toBeTruthy();
    expect(box().props.value).toBe("linen");
    expect(recipeRequests(sent)).toEqual([expect.objectContaining({ params: { q: "linen" } })]);
    expect(screen).toHaveSearchParams({ tab: "crafting", recipe: "linen" });
  });

  it("reads nothing out when it opens, and the count once the reader has searched", async () => {
    await openCrafting({ [RECIPES]: (_body, params) => ({ status: 200, data: answer(String(params.q), [LINEN]) }) }, `${PAGE}?recipe=linen`);
    await screen.findByText('1 recipe matching "linen"');
    await settle(1_000);
    expect(said()).toEqual([]);
    await search("linen ");
    await settle(1_000);
    expect(said()).toEqual([]);
    await search("ling");
    await screen.findByText('1 recipe matching "ling"');
    await settle(1_000);
    expect(said()).toEqual(['1 recipe matching "ling"']);
  });

  it("cuts a search longer than the server takes to its first characters, once, and says so until the reader types", async () => {
    const long = "a".repeat(RECIPE_QUERY_MAX_LENGTH + 20);
    const sent = await openCrafting({ [RECIPES]: ok(answer("a", [])) }, `${PAGE}?recipe=${long}`);
    expect(await screen.findByTestId(GUILD_TEST_IDS.recipeCut)).toHaveTextContent(RECIPE_SEARCH_COPY.cut(RECIPE_QUERY_MAX_LENGTH));
    expect(box().props.value).toBe("a".repeat(RECIPE_QUERY_MAX_LENGTH));
    expect(counter()).toHaveTextContent("60 / 60");
    await settle(RECIPE_SEARCH_DEBOUNCE_MS);
    expect(screen).toHaveSearchParams({ tab: "crafting", recipe: "a".repeat(RECIPE_QUERY_MAX_LENGTH) });
    expect(recipeRequests(sent).every((request) => request.params.q === "a".repeat(RECIPE_QUERY_MAX_LENGTH))).toBe(true);
    await fireEvent.changeText(box(), "linen");
    expect(screen.queryByTestId(GUILD_TEST_IDS.recipeCut)).toBeNull();
  });
});

describe("when the search can't be answered", () => {
  it("says so with Try again, which searches again in place", async () => {
    let calls = 0;
    await openCrafting({ [RECIPES]: () => (++calls === 1 ? { status: 502, data: { detail: "no" } } : { status: 200, data: answer("linen", [LINEN]) }) });
    await search("linen");
    expect(await screen.findByText(RECIPE_SEARCH_PROBLEM)).toBeTruthy();
    expect(screen.queryAllByTestId(GUILD_TEST_IDS.recipe)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findByText('1 recipe matching "linen"')).toBeTruthy();
    expect(screen.queryByText(RECIPE_SEARCH_PROBLEM)).toBeNull();
    expect(calls).toBe(2);
  });

  it("holds every search back for the wait a 429 names, counting down, then searches what is typed by itself", async () => {
    let calls = 0;
    const sent = await openCrafting({
      [RECIPES]: (_body, params) => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "3" } } : { status: 200, data: answer(String(params.q), [LINEN]) }),
    });
    await search("linen");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.held("3 seconds"))).toBeTruthy();
    expect(screen.queryByText(RECIPE_SEARCH_PROBLEM)).toBeNull();
    expect(screen.queryByRole("button", { name: GUILD_NOTICE_COPY.retry })).toBeNull();
    await settle(1_000);
    expect(screen.getByText(RECIPE_SEARCH_COPY.held("2 seconds"))).toBeTruthy();
    // Typing meanwhile is allowed, and sends nothing.
    await search("linen shirt");
    expect(recipeRequests(sent)).toHaveLength(1);
    await settle(1_000);
    expect(screen.getByText(RECIPE_SEARCH_COPY.held("1 second"))).toBeTruthy();
    await settle(1_000);
    expect(await screen.findByText('1 recipe matching "linen shirt"')).toBeTruthy();
    expect(recipeRequests(sent).map((request) => request.params.q)).toEqual(["linen", "linen shirt"]);
    expect(screen.queryByText(/Searching again in/)).toBeNull();
  });

  it("searches the same words again once the wait ends, once, and holds only that once", async () => {
    let calls = 0;
    const sent = await openCrafting({ [RECIPES]: () => (++calls === 1 ? { status: 429, data: { detail: "no" }, headers: { "retry-after": "2" } } : { status: 200, data: answer("linen", [LINEN]) }) });
    await search("linen");
    await screen.findByText(RECIPE_SEARCH_COPY.held("2 seconds"));
    await settle(2_000);
    expect(await screen.findByText('1 recipe matching "linen"')).toBeTruthy();
    expect(recipeRequests(sent)).toHaveLength(2);
    expect(screen.queryByText(/Searching again in/)).toBeNull();
    await settle(5_000);
    expect(recipeRequests(sent)).toHaveLength(2);
  });

  it("is told once that searches are held back, not at every tick", async () => {
    await openCrafting({ [RECIPES]: () => ({ status: 429, data: { detail: "no" }, headers: { "retry-after": "5" } }) });
    await search("linen");
    await screen.findByText(RECIPE_SEARCH_COPY.held("5 seconds"));
    await settle(3_000);
    expect(said()).toEqual([RECIPE_SEARCH_COPY.heldAnnouncement]);
  });

  it("waits the limit's own window when a 429 names none", async () => {
    await openCrafting({ [RECIPES]: () => ({ status: 429, data: { detail: "no" } }) });
    await search("linen");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.held(`${GUILD_RATE_WINDOW_SECONDS} seconds`))).toBeTruthy();
  });

  it("keeps the matches already shown while searches are held back", async () => {
    await openCrafting({ [RECIPES]: (_body, params) => (params.q === "linen" ? { status: 200, data: answer("linen", [LINEN]) } : { status: 429, data: { detail: "no" }, headers: { "retry-after": "30" } }) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    await search("linen shirt");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.held("30 seconds"))).toBeTruthy();
    expect(cards()).toHaveLength(1);
    expect(StyleSheet.flatten(cards()[0].props.style).opacity).toBe(GUILD_STALE_OPACITY);
  });
});

describe("the recipe book", () => {
  it("is not asked for while nothing is searched, and says when it didn't load, with Try again, leaving the names plain meanwhile", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    expect(await screen.findByText(RECIPE_SEARCH_COPY.recipeBookProblem)).toBeTruthy();
    expect(screen.getByText("Bolt of Linen Cloth")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Bolt of Linen Cloth" })).toBeNull();
    await fireEvent.press(within(screen.getByTestId(GUILD_TEST_IDS.recipeBookProblem)).getByRole("button", { name: GUILD_NOTICE_COPY.retry }));
    expect(await screen.findByRole("link", { name: "Bolt of Linen Cloth" })).toBeTruthy();
    expect(screen.queryByText(RECIPE_SEARCH_COPY.recipeBookProblem)).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("the list", () => {
  it("keeps taps working with the keyboard up and puts it away on a drag, like the roster", async () => {
    await openCrafting({ [RECIPES]: ok(answer("linen", [LINEN])) });
    await search("linen");
    await screen.findByText('1 recipe matching "linen"');
    const list = screen.getByTestId(GUILD_TEST_IDS.crafting);
    expect(list.props.keyboardShouldPersistTaps).toBe("handled");
    expect(list.props.keyboardDismissMode).toBe("on-drag");
    // The keyboard-aware scroll view, which lifts the search box clear of the keyboard (a plain list left it behind).
    expect(list.props.bottomOffset).toBeGreaterThan(0);
  });

  it("shows why the guild didn't load, in place of the tab, as the other tabs do", async () => {
    serve({ [ASK]: () => ({ status: 502, data: { detail: "no" } }) });
    await renderApp(CRAFTING);
    expect(await screen.findByText(GUILD_LOAD_PROBLEM)).toBeTruthy();
  });

  it("sketches the search box and its line while the guild loads", async () => {
    serve({ [ASK]: never });
    await renderApp(CRAFTING);
    expect(await screen.findByTestId(GUILD_TEST_IDS.craftingSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(GUILD_TEST_IDS.crafting)).toBeNull();
  });
});

describe("the tab strip", () => {
  let scrollTo: jest.SpyInstance;
  beforeAll(() => {
    scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
  });
  afterAll(() => scrollTo.mockRestore());
  const TAB = 100;
  const layout = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 44 } } });

  it("slides sideways with every tab on one line, and brings the open tab into view", async () => {
    serve({ [ASK]: ok(testGuild()) });
    scrollTo.mockClear();
    await renderApp(CRAFTING);
    await screen.findByTestId(GUILD_TEST_IDS.crafting);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((each) => within(each).getByText(/./).props.numberOfLines)).toEqual([1, 1, 1, 1, 1, 1]);
    const row = tabs[0].parent!.parent!;
    expect(row.props.horizontal).toBe(true);
    await fireEvent(row, "layout", layout(0, 3 * TAB));
    await fireEvent(row, "contentSizeChange", 6 * TAB, 44);
    for (const [index, each] of tabs.entries()) await fireEvent(each, "layout", layout(index * TAB, TAB));
    // Four tabs in, the last two (Roster, Help each other) still out of view: Who can craft? ends a margin short of the edge.
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 4 * TAB + spacing.xs - 3 * TAB, animated: false });
  });
});
