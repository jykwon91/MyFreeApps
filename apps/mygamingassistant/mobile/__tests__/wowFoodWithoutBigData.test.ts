/**
 * The food routes load without reading the food files: they are read only when a screen opens.
 * The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const FILES = ["food/foods.json", "food/consumables.json", "food/classic/recipeSources.json", "food/classic/trainerSkills.json"];
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the food routes", () => {
  it.each(["../app/(app)/wow-forever/food/index", "../app/(app)/wow-forever/food/[foodId]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
