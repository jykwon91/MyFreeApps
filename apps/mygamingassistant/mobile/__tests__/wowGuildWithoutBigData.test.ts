/**
 * The guild route file loads without reading the item list, the icon map, the crafting files, the world map data or the dungeon quests: the icon map
 * is read when the screen opens (through the platform's lazy import), and nothing is read by importing the screen. The route files load here with
 * all of them throwing. Its own data (the title and milestone lists, the class colours and the talent-tree index, 1.7 KB) is small and stays in.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = "../../api-client/src/wow/data";
const jsonIn = (dir: string) => readdirSync(join(__dirname, DATA, dir)).filter((name) => name.endsWith(".json")).map((name) => `${dir}/${name}`);
const craftingFiles = ["professions/crafting", "professions/crafting/classic"].flatMap(jsonIn);
const itemPageShards = ["items/pages", "items/pages/classic"].flatMap(jsonIn);
const BIG = ["food/foods.json", "items/itemCategories.json", "items/items.json", "icons/wowIcons.json", "worldMap/zones.json", "worldMap/travel.json", "dungeons/classic/dungeonQuests.json", "guild/enchantAppliers.json", "guild/resistFights.json"];
for (const file of [...BIG, ...craftingFiles, ...itemPageShards]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the guild route", () => {
  it.each(["../app/(app)/wow-forever/topdeadcenter", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });

  it("has its route file named for the guild, as the website's path is", () => {
    const { GUILD_ROUTE } = jest.requireActual<typeof import("../src/constants/wowGuild")>("../src/constants/wowGuild");
    const { GUILD_PAGE_PATH } = jest.requireActual<typeof import("@mygamingassistant/api-client/wow/data/guild/guildConfig")>("@mygamingassistant/api-client/wow/data/guild/guildConfig");
    expect(existsSync(join(__dirname, "../app/(app)/wow-forever", `${GUILD_ROUTE}.tsx`))).toBe(true);
    expect(GUILD_PAGE_PATH).toBe(`/wow-forever/${GUILD_ROUTE}`);
  });
});
