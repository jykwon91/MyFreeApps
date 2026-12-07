/**
 * The Changes screen loads with the item-icon map, the 1.3 MB item list and the food, recipe-source and rank-trainer data kept out:
 * its rows carry the item an icon belongs to, and the screen looks the picture up when it draws. The route files and every
 * category's rows load here with all five throwing.
 */
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["icons/wowIcons.json", "items/items.json", "food/foods.json", "food/classic/recipeSources.json", "worldMap/classic/classicRankTrainers.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the changes route", () => {
  it.each(["../app/(app)/wow-forever/changes", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });

  it.each(["talents", "spells", "items", "quests", "zones"] as const)("loads the %s rows without them", async (category) => {
    await expect(loadChangeRows(category)).resolves.not.toHaveLength(0);
  });
});
