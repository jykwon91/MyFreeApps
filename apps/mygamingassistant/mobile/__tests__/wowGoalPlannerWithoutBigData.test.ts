/**
 * The Goal planner route file loads without reading the item list, the gear files, the icon map, the item pages, the crafting and recipe files, the
 * quests, the World Map's places and travel, the talent trees, the food data or the gold data the plan could reach: they are read when the screen opens
 * (through the platform's lazy import), the icon map by the first icon, and nothing is read by importing the screen. The route files load here with
 * all of them throwing.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const jsonIn = (dir: string) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`);
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap(jsonIn);
const questShards = ["quests", "quests/classic"].flatMap(jsonIn);
const talentFiles = ["talents", "talents/classic"].flatMap(jsonIn);
const craftingFiles = ["professions/crafting", "professions/crafting/classic"].flatMap(jsonIn);
const BIG = ["icons/wowIcons.json", "items/items.json", "gear/gearFacts.json", "gear/classic/gearSources.json", "food/foods.json", "food/classic/recipeSources.json", "worldMap/classic/classicQuests.json", "worldMap/mapMasks.json", "worldMap/areas.json", "worldMap/zones.json", "worldMap/travel.json", "worldMap/classic/classicServices.json", "worldMap/classic/classicCreatures.json", "quests/questIndex.json", "character/recipeSpells.json", "professions/crafting/classic/trainerNpcSpells.json"];
for (const file of [...BIG, ...talentFiles, ...itemPageShards, ...questShards, ...craftingFiles]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Goal planner routes", () => {
  it.each(["../app/(app)/wow-forever/goal-planner", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
