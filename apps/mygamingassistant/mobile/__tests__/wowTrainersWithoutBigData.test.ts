/**
 * The Trainers route files load without reading the trainer, recipe or icon files: they are read only when a screen opens.
 * The route files load here with all of them throwing.
 *
 * One small file stays in on purpose: `worldMap/classic/classicRankTrainers.json` (10 KB) is the trainer list behind every rank, which
 * the shared rank-trainer lists (Professions and Recipes use them too) read synchronously at module load through
 * `data/professions/rankTrainers`; it is already in every route's bundle and the profession page needs it for its first frame.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const FILES = [
  "worldMap/classic/classicServices.json",
  "spellbook/mage.json",
  "icons/wowIcons.json",
  "professions/crafting/tailoring.json",
  "professions/crafting/classic/trainerNpcSpells.json",
  "character/recipeSpells.json",
  "items/itemCategories.json",
  "food/foods.json",
];
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the trainers routes", () => {
  it.each(["../app/(app)/wow-forever/trainers/index", "../app/(app)/wow-forever/trainers/[subject]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
