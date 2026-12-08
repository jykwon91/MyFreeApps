/**
 * The Dungeons route files load without reading the dungeon files: they are read only when a screen opens.
 * The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const FILES = [
  "dungeons/classic/dungeonQuests.json",
  "dungeons/dungeonQuestsSeen.json",
  "dungeons/foreverDungeonQuests.json",
  "worldMap/foreverDungeons.json",
  "dungeons/dungeonFacts.json",
  "dungeons/classic/bossLoot.json",
  "dungeons/classic/entryRequirements.json",
  "dungeons/lootItems.json",
  "worldMap/travel.json",
  "worldMap/classic/classicInteriors.json",
];
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the dungeons routes", () => {
  it.each(["../app/(app)/wow-forever/dungeons/index", "../app/(app)/wow-forever/dungeons/[slug]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
