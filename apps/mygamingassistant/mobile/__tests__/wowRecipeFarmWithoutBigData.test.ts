/**
 * The Farm the materials route file loads without reading the Classic creature drops (farmDrops.json, 483 KB), the crafting recipe files, the Classic
 * sources, the trainer skills, the item categories, the item list, the food data or the icon map: they are read when the screen opens (through the
 * platform's lazy import), the icon map by the first icon, and nothing is read by importing the screen. The route files load here with all of them throwing.
 *
 * The same two small files as the Recipes route stay in on purpose: `worldMap/classic/classicRankTrainers.json` (10 KB, the trainer list an open recipe shows)
 * and `npcs/classic/npcSides.json` (9.6 KB, read when `data/sourceDecode` loads, which every source decoder shares).
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const jsonIn = (dir: string) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`);
const craftingFiles = ["professions/crafting", "professions/crafting/classic"].flatMap(jsonIn);
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap(jsonIn);
const BIG = ["farm/classic/farmDrops.json", "food/foods.json", "food/classic/recipeSources.json", "food/classic/trainerSkills.json", "items/itemCategories.json", "items/items.json", "icons/wowIcons.json", "worldMap/zones.json", "worldMap/travel.json", "dungeons/classic/dungeonQuests.json"];
for (const file of [...BIG, ...craftingFiles, ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Farm the materials route", () => {
  it.each(["../app/(app)/wow-forever/recipes/farm", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
