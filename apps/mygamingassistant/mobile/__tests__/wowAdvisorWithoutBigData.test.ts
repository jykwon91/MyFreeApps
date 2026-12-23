/**
 * The Advisor route file loads without reading the item list, the gear files, the icon map, the item pages, the crafting files, the quests, the
 * World Map's places, the talent trees, the food data or the Advisor's own data (cooldown crafts, quest rewards, the profession recipe lists and the
 * item effects) that the advice, an item sheet or a quest could reach: they are read when the screen opens (through the platform's lazy import),
 * the icon map by the first icon, and nothing is read by importing the screen. The route files load here with all of them throwing.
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
const BIG = ["icons/wowIcons.json", "items/items.json", "gear/gearFacts.json", "gear/classic/gearSources.json", "food/foods.json", "food/classic/recipeSources.json", "preBis/foreverQuests.json", "worldMap/classic/classicQuests.json", "worldMap/mapMasks.json", "worldMap/areas.json", "worldMap/zones.json", "worldMap/travel.json", "worldMap/classic/classicServices.json", "quests/questIndex.json", "dungeons/classic/dungeonQuests.json", "reputation/reputationRewards.json", "reputation/classic/reputationRewardSources.json", "advisor/cooldownCrafts.json", "advisor/questRewards.json", "advisor/professionRecipes.json", "lootAddon/itemEffects.json", "character/recipeSpells.json"];
for (const file of [...BIG, ...talentFiles, ...itemPageShards, ...questShards, ...craftingFiles]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Advisor routes", () => {
  it.each(["../app/(app)/wow-forever/advisor", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
