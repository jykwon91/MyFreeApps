import { readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The Making gold route files load without reading the farm file, the Classic sources and zones behind the herb ranking, or the icon
 * map, the recipe items and the item pages: they are read only when the screen opens. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap((dir) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`));
for (const file of ["gold/classic/goldFarms.json", "professions/crafting/classic/sources.json", "professions/crafting/classic/skinning.json", "icons/wowIcons.json", "worldMap/zones.json", "items/items.json", "professions/crafting/recipeItems.json", ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Making gold route", () => {
  it.each(["../app/(app)/wow-forever/gold", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
