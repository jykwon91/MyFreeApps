import { readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The Legacy planner's route files load without reading its data file, the icon map, the item list or the item pages: the planner's
 * icons come from the icon build number alone, and `legacy.json` is read only when the screen opens. The route files load here with all
 * of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap((dir) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`));
for (const file of ["legacy/legacy.json", "icons/wowIcons.json", "items/items.json", ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Legacy planner route", () => {
  it.each(["../app/(app)/wow-forever/legacy", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
