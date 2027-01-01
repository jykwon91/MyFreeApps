/**
 * The Playstyle builds route files load without reading the item list, the gear files, the icon map, the item pages, the talent trees or
 * the food data an item sheet could reach (the 10 KB rank-trainer file is not listed: the gear ranker imports it directly): they are read when the screen opens (through the platform's lazy import), the
 * icon map by the first icon, and nothing is read by importing the screen. The route files load here with all of them throwing.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const jsonIn = (dir: string) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`);
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap(jsonIn);
const talentFiles = ["talents", "talents/classic"].flatMap(jsonIn);
for (const file of ["icons/wowIcons.json", "items/items.json", "gear/gearFacts.json", "gear/classic/gearSources.json", "food/foods.json", "food/classic/recipeSources.json", ...talentFiles, ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Playstyle builds routes", () => {
  it.each(["../app/(app)/wow-forever/builds/index", "../app/(app)/wow-forever/builds/[style]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
