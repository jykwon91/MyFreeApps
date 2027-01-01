/**
 * The Ask route files load without any of the big WoW data files, the icon map or the item pages: the screen asks for
 * each when Claude's lookup needs it (and the map's zones with the page's own loader). The route files load here with
 * all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["items/items.json", "icons/wowIcons.json", "worldMap/zones.json", "gear/gearFacts.json", "gear/classic/gearSources.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Ask route", () => {
  it.each(["../app/(app)/wow-forever/ask", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
