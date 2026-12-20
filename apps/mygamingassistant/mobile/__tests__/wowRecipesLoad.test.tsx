import { loadRecipeBook } from "@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { RECIPES_MESSAGES, RECIPES_SKELETON_ROWS, RECIPES_TEST_IDS } from "../src/constants/wowRecipes";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook", () => ({ loadRecipeBook: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadRecipeBook);
const PIECES = [RECIPES_TEST_IDS.search, RECIPES_TEST_IDS.professions, RECIPES_TEST_IDS.category, RECIPES_TEST_IDS.faction];

beforeAll(() => configureWowPlatform(phoneWowPlatform));
beforeEach(() => load.mockReset());

describe("the recipes while they load", () => {
  it("draws the search, the filters and the prompt as an outline when nothing is asked for yet", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/recipes");
    for (const id of PIECES) expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    expect(screen.getByLabelText(RECIPES_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(RECIPES_TEST_IDS.prompt, HIDDEN)).toBeTruthy();
    expect(screen.queryAllByTestId(RECIPES_TEST_IDS.skeletonRow, HIDDEN)).toHaveLength(0);
  });

  it("draws closed rows when a link already asks for a profession's recipes", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/recipes?p=tailoring");
    expect(await screen.findAllByTestId(RECIPES_TEST_IDS.skeletonRow, HIDDEN)).toHaveLength(RECIPES_SKELETON_ROWS);
    expect(screen.queryByTestId(RECIPES_TEST_IDS.prompt, HIDDEN)).toBeNull();
  });
});

describe("the recipes when they can't load", () => {
  it("says so with Try again, which loads them again in place and lists them", async () => {
    const real = jest.requireActual<{ loadRecipeBook: () => Promise<readonly RecipeEntry[]> }>("@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook");
    const book = await real.loadRecipeBook();
    let arrive: (entries: readonly RecipeEntry[]) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/recipes?p=firstaid");
    expect(await screen.findByText(RECIPES_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive(book));
    expect(await screen.findByText("Linen Bandage")).toBeTruthy();
    expect(screen.queryByText(RECIPES_MESSAGES.loadError)).toBeNull();
  });
});
