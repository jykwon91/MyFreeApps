/**
 * The Professions route files load without reading the icon map, the crafting recipe files, the Classic sources, the trainer skills,
 * the item categories, the gathering data (the Classic sources again, the zones, skinning) or the item list: they are read only when
 * the screen opens a guide. The route files load here with all of them throwing.
 *
 * Two small files stay in on purpose. `worldMap/classic/classicRankTrainers.json` (10 KB) is the trainer list behind every rank
 * banner, "Get started" card and milestone, which the first frame draws before any recipe file has arrived: `CRAFTING_RANKS` and the
 * rank-trainer lists read it synchronously at module load. `npcs/classic/npcSides.json` (9.6 KB) is read when `data/sourceDecode`
 * loads, which every source decoder (crafting, gathering, food, quests, dungeons) shares: making it lazy means changing all of them
 * to wait for it, for under 10 KB.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const CRAFTING = ["tailoring", "enchanting", "alchemy", "blacksmithing", "leatherworking", "engineering", "firstaid", "mining", "recipeItems"].map((name) => `professions/crafting/${name}.json`);
const FILES = [
  ...CRAFTING,
  "professions/crafting/classic/sources.json",
  "professions/crafting/classic/skinning.json",
  "professions/crafting/classic/trainerSkills.json",
  "items/itemCategories.json",
  "items/items.json",
  "icons/wowIcons.json",
  "worldMap/zones.json",
];
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the Professions route", () => {
  it.each(["../app/(app)/wow-forever/professions", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
