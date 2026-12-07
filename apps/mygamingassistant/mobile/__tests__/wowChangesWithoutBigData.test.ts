/**
 * The Changes screen loads with the item-icon map, the 1.3 MB item list and the food, recipe-source and rank-trainer data kept out:
 * its rows carry the item an icon belongs to, and the screen looks the picture up when it draws. The route files and every
 * category's rows load here with all five throwing.
 */
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// Hoisted above the loader's import, so its own imports are held to it too.
jest.mock("@mygamingassistant/api-client/wow/data/icons/wowIcons.json", () => {
  throw new Error("wowIcons.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/items/items.json", () => {
  throw new Error("items.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/food/foods.json", () => {
  throw new Error("foods.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/food/classic/recipeSources.json", () => {
  throw new Error("recipeSources.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/worldMap/classic/classicRankTrainers.json", () => {
  throw new Error("classicRankTrainers.json was loaded");
});

describe("the changes route", () => {
  it.each(["../app/(app)/wow-forever/changes", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });

  it.each(["talents", "spells", "items", "quests", "zones"] as const)("loads the %s rows without them", async (category) => {
    await expect(loadChangeRows(category)).resolves.not.toHaveLength(0);
  });
});
