/**
 * The Auction house screen loads with the item list, the item categories, the crafting files and the food data kept out: it
 * reads the price list and the icon map, nothing else. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["items/items.json", "items/itemCategories.json", "food/foods.json", "food/classic/recipeSources.json", "professions/crafting/tailoring.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the auction house route", () => {
  it.each(["../app/(app)/wow-forever/auction-house", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
