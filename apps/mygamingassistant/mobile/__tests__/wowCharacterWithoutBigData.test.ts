/**
 * The character screens' route files (loaded with the app, since expo-router opens every route at start-up) must not pull in the
 * big data files behind the sheet's sections: the talent trees, the crafting recipe files and what hangs off them, the changes,
 * quests, gear and reputation-reward data, and the icon and item maps. Each loads only when the section that reads it is opened.
 * Every data file over 15 KB throws here if anything reaches it, however it got there, but the one the sheet names recipes by.
 */
import { readdirSync, statSync } from "fs";
import { join } from "path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const DATA_DIR = join(__dirname, "../../api-client/src/wow/data");
const BIG_FILE_BYTES = 15_000;
/** Read by the sheet's recipe grouping, and small: Blizzard's recipe ids as the crafting files' spell ids. */
const READ_BY_THE_SHEET = new Set(["character/recipeSpells.json"]);

function bigJsonFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return bigJsonFiles(path);
    return entry.name.endsWith(".json") && statSync(path).size > BIG_FILE_BYTES && !READ_BY_THE_SHEET.has(path.slice(DATA_DIR.length + 1)) ? [path] : [];
  });
}

const big = bigJsonFiles(DATA_DIR);
for (const file of big) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file.slice(DATA_DIR.length + 1)}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the character screens' route files", () => {
  it("find the big data files to keep out", () => {
    expect(big.length).toBeGreaterThan(20);
    expect(big.map((file) => file.slice(DATA_DIR.length + 1))).toEqual(expect.arrayContaining(["talents/warlock.json", "professions/crafting/tailoring.json", "icons/wowIcons.json", "items/items.json"]));
  });

  it("load without any of them", () => {
    for (const file of ["../app/(app)/wow-forever/character/index", "../app/(app)/wow-forever/character/[slug]"]) {
      expect(jest.requireActual<{ default: unknown }>(file).default).toBeInstanceOf(Function);
    }
  });
});
