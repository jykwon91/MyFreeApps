/**
 * The Quests route files load without reading the quest index, the seen file, the 64 quest shards, the reward items or the item list:
 * they are read only when a screen opens. The route files load here with all of them throwing.
 */
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const FILES = [
  "quests/questIndex.json",
  "quests/questSeen.json",
  "quests/questRewardItems.json",
  ...Array.from({ length: 64 }, (_, at) => `quests/classic/${String(at).padStart(2, "0")}.json`),
  "worldMap/zones.json",
  "worldMap/classic/classicInteriors.json",
  "worldMap/classic/classicDungeons.json",
  "icons/wowIcons.json",
  "items/items.json",
];
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the quests routes", () => {
  it.each(["../app/(app)/wow-forever/quests/index", "../app/(app)/wow-forever/quests/[id]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
