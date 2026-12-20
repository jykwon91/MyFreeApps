/**
 * The Vendors route files load without reading the Vendors files, the icon map, the item list or the gear files: they are read only
 * when the screen opens. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["vendors/vendorItems.json", "vendors/classic/vendorSources.json", "icons/wowIcons.json", "worldMap/zones.json", "items/items.json", "gear/gearFacts.json", "gear/classic/gearSources.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the vendors route", () => {
  it.each(["../app/(app)/wow-forever/vendors", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
