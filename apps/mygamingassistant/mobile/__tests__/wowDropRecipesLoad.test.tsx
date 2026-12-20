import { loadDropRecipes } from "@mygamingassistant/api-client/wow/lib/dropRecipes/loadDropRecipes";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { DROP_RECIPES_MESSAGES, DROP_RECIPES_SKELETON_CARDS, DROP_RECIPES_TEST_IDS } from "../src/constants/wowDropRecipes";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/dropRecipes/loadDropRecipes", () => ({ loadDropRecipes: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadDropRecipes);
const RECIPE: DropRecipe = {
  key: "enchanting:1",
  profession: "enchanting",
  spell: 1,
  name: "Enchant Test Recipe",
  icon: null,
  skill: 100,
  item: { id: 1, name: "Formula: Enchant Test Recipe" },
  bindOnPickup: false,
  sources: ["random"],
  targets: [],
  moreTargets: 0,
  instanceDrops: [],
  random: { mobs: 12, levels: [10, 20], zones: [] },
  bestChance: 0,
};

beforeEach(() => load.mockReset());

describe("the drop-only recipes while their data loads", () => {
  it("draws the page's own pieces as an outline, under the same test ids", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/recipe-drops");
    for (const id of [DROP_RECIPES_TEST_IDS.known, DROP_RECIPES_TEST_IDS.profession, DROP_RECIPES_TEST_IDS.sort, DROP_RECIPES_TEST_IDS.filterBar, DROP_RECIPES_TEST_IDS.count]) {
      expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(DROP_RECIPES_TEST_IDS.card, HIDDEN)).toHaveLength(DROP_RECIPES_SKELETON_CARDS);
    expect(screen.getByLabelText(DROP_RECIPES_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });
});

describe("the drop-only recipes when their data can't load", () => {
  it("says so with Try again, which loads it again in place and shows the recipes", async () => {
    let arrive: (recipes: readonly DropRecipe[]) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/recipe-drops");
    expect(await screen.findByText(DROP_RECIPES_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive([RECIPE]));
    expect(await screen.findByText("Enchant Test Recipe")).toBeTruthy();
    expect(screen.queryByText(DROP_RECIPES_MESSAGES.loadError)).toBeNull();
  });
});
