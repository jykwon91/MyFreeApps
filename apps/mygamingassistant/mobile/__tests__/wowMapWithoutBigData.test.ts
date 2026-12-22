/**
 * The World Map route file loads without reading the map's data: the outlines, the areas, the zones, the travel
 * network, the services, the quests, the NPC index and the dungeon interiors are read when the screen opens (the NPC
 * index only once the search is first used), and nothing is read by importing the screen. The route files load here
 * with all of them throwing.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const jsonIn = (dir: string) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`);
// mapMasks, areas, zones, travel, satellite, and the Classic services, quests, creatures (the NPC index), dungeons and interiors.
const BIG = ["worldMap", "worldMap/classic"].flatMap(jsonIn);
for (const file of BIG) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the World Map routes", () => {
  it.each(["../app/(app)/wow-forever/map", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
