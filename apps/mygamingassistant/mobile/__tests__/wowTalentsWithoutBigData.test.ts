/**
 * The Talents route files load without reading the item list or the icon map: the calculator draws icons from the build number alone,
 * and a class's trees are read only when its screen opens. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["talents/mage.json", "talents/classic/mage.json", "icons/wowIcons.json", "items/items.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the talents routes", () => {
  it.each(["../app/(app)/wow-forever/talents/index", "../app/(app)/wow-forever/talents/[class]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
