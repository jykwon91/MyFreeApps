/**
 * The drop-only recipes route files load without reading the recipe files, the Classic sources, the trainer skills or the icon
 * map: they are read only when the screen opens. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const CRAFTING = ["tailoring", "enchanting", "alchemy", "blacksmithing", "leatherworking", "engineering", "firstaid"].map((name) => `professions/crafting/${name}.json`);
for (const file of [...CRAFTING, "professions/crafting/classic/sources.json", "professions/crafting/classic/trainerSkills.json", "icons/wowIcons.json", "items/items.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the drop-only recipes route", () => {
  it.each(["../app/(app)/wow-forever/recipe-drops", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
