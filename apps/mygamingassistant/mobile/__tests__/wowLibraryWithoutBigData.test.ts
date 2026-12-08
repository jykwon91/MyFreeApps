/**
 * The Library route files load without reading the library file, the icon map or the item list: they are read only when the
 * screen opens. The route files load here with all three throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["library/library.json", "icons/wowIcons.json", "items/items.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the library route", () => {
  it.each(["../app/(app)/wow-forever/library", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
