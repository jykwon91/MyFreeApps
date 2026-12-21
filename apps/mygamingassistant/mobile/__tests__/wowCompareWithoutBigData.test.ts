import { readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The Item Compare route file loads without reading the item list, the icon map, the item pages, or the food and rank-trainer data an
 * item sheet could reach: the list is read when the screen opens (through the platform's lazy import), the icon map by the first icon,
 * and nothing is read by importing the screen. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap((dir) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`));
for (const file of ["icons/wowIcons.json", "items/items.json", "food/foods.json", "food/classic/recipeSources.json", "worldMap/classic/classicRankTrainers.json", ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Item Compare route", () => {
  it.each(["../app/(app)/wow-forever/compare", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
